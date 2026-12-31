import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { UserSettingProvider } from '../Contexts/UserSettingsContext';
import LanguageProvider from '../LanguageProvider';
import { HymnsDataProvider } from '../Providers/HymnsDataProvider/HymnsDataProvider';
import type { LearnCatalog } from './catalog';
import type { Offer } from './discovery';
import LearnPage from './LearnPage';

const season = { id: 'annual', order: 1, name: 'Annual', nameAr: 'سنوي' };
const hymn = { id: 'cross', order: 1, name: 'Hymn of the Cross', nameAr: 'لحن الصليب' };
const lesson: Offer = {
  sessionId: 'one', title: { en: 'First' }, language: 'coptic',
  recordings: [{ id: 'a', formats: ['text'] }, { id: 'b', formats: ['horizontal'] }],
};
const catalog: LearnCatalog = {
  partial: false,
  items: [
    { season, service: { id: 'am', name: 'Morning', nameAr: 'باكر', order: 1 }, hymn, offers: [lesson] },
    { season, service: { id: 'pm', name: 'Evening', nameAr: 'عشية', order: 2 }, hymn,
      offers: [lesson, { ...lesson, sessionId: 'two', language: 'english' }] },
  ],
};

function Reader() {
  const navigate = useNavigate();
  const { state } = useLocation();
  return <button onClick={() => navigate(-1)}>Return to {state.learnQuery}</button>;
}

function open(path = '/Learn?lang=en') {
  render(<MemoryRouter initialEntries={[path]}>
    <LanguageProvider><UserSettingProvider>
      <Routes>
        <Route path="/Learn/:seasonId?/:serviceId?" element={<LearnPage />} />
        <Route path="/Seasons/*" element={<Reader />} />
      </Routes>
    </UserSettingProvider></LanguageProvider>
  </MemoryRouter>);
}

beforeEach(() => {
  localStorage.clear();
  jest.spyOn(HymnsDataProvider.prototype, 'getLearnCatalog').mockResolvedValue(catalog);
});
afterEach(() => jest.restoreAllMocks());

test('counts unique sessions, browses specific services and links to their Learn reader', async () => {
  open();
  fireEvent.click(await screen.findByRole('link', { name: 'Annual 2' }));
  expect(screen.getByRole('link', { name: 'Morning 1' })).toBeVisible();
  fireEvent.click(screen.getByRole('link', { name: 'Evening 2' }));
  expect(screen.getByRole('link', { name: /Hymn of the Cross Coptic · English/ }))
    .toHaveAttribute('href', '/Seasons/annual/services/pm/hymns/cross/learn?lang=en');
  fireEvent.click(screen.getByRole('link', { name: 'Learn' }));
  expect(screen.getByRole('searchbox')).toBeVisible();
  expect(HymnsDataProvider.prototype.getLearnCatalog).toHaveBeenCalledTimes(1);
});

test('Arabic navigation groups bilingual matches, retains the search on Back and keeps query text out of lesson links', async () => {
  open('/Learn?lang=ar');
  const search = await screen.findByRole('searchbox', { name: 'ابحث عن لحن' });
  expect(screen.getByRole('link', { name: 'سنوي ٢' })).toBeVisible();
  fireEvent.change(search, { target: { value: 'الصَّليب' } });
  expect(screen.getByRole('link', { name: /لحن الصليب.*باكر/ })).toBeVisible();
  expect(screen.getAllByRole('link')).toHaveLength(2);
  fireEvent.change(search, { target: { value: 'CROSS' } });
  const link = screen.getByRole('link', { name: /باكر/ });
  expect(link).toHaveAttribute('href', '/Seasons/annual/services/am/hymns/cross/learn?lang=ar');
  fireEvent.click(link);
  fireEvent.click(screen.getByRole('button', { name: 'Return to CROSS' }));
  expect(await screen.findByRole('searchbox')).toHaveValue('CROSS');
});

test('Cross has one linked title plus a link for every other service', async () => {
  const items = ['first', 'second', 'third', 'fourth'].map(id => ({
    ...catalog.items[0], service: { ...catalog.items[0].service, id, name: id },
  }));
  jest.mocked(HymnsDataProvider.prototype.getLearnCatalog).mockResolvedValueOnce({ items, partial: false });
  open('/Learn?lang=en&q=Cross');
  const result = await screen.findByRole('listitem');
  const links = within(result).getAllByRole('link');
  expect(links).toHaveLength(4);
  expect(links[0]).toHaveAccessibleName('Hymn of the Cross Annual · first · Coptic');
  items.forEach(({ service }, index) => {
    expect(links[index]).toHaveAttribute('href', `/Seasons/annual/services/${service.id}/hymns/cross/learn?lang=en`);
  });
  items.slice(1).forEach(({ service }, index) => {
    expect(links[index + 1]).toHaveAccessibleName('Annual · ' + service.name);
  });
  fireEvent.click(links[3]);
  fireEvent.click(screen.getByRole('button', { name: 'Return to Cross' }));
  expect(await screen.findByRole('searchbox')).toHaveValue('Cross');
});

test('the first available service becomes primary after language filtering', async () => {
  localStorage.setItem('hazzat.reader-settings', JSON.stringify({ contentLanguages: ['English'] }));
  open('/Learn?lang=en&q=Cross');
  expect(await screen.findByRole('link')).toHaveAccessibleName('Hymn of the Cross Annual · Evening · English');
  expect(screen.queryByText('Also in')).toBeNull();
});

test('Settings refilters the catalog while keeping the navigation language', async () => {
  localStorage.setItem('hazzat.reader-settings', JSON.stringify({ contentLanguages: ['Arabic'] }));
  open();
  expect(await screen.findByRole('status')).toHaveTextContent('No learning recordings');
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  const dialog = within(screen.getByRole('dialog'));
  fireEvent.click(dialog.getByRole('checkbox', { name: 'English' }));
  fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
  fireEvent.click(await screen.findByRole('link', { name: 'Annual 1' }));
  expect(screen.queryByText('Morning')).toBeNull();
  expect(screen.getByRole('link', { name: 'Evening 1' })).toBeVisible();
});

test('leaves available results usable during partial failure and supports retry', async () => {
  jest.mocked(HymnsDataProvider.prototype.getLearnCatalog).mockResolvedValueOnce({ ...catalog, partial: true });
  open();
  expect(await screen.findByRole('alert')).toHaveTextContent('Some hymns');
  expect(screen.getByRole('link', { name: 'Annual 2' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('searchbox')).toBeVisible();
  expect(screen.queryByRole('alert')).toBeNull();
});

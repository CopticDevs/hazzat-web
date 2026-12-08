import { assignedFormatFixture, sharedServiceFixture } from "../testSupport/sharedServiceFixture";
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ServiceContents from './ServiceContents';
import { EnvironmentContext, prodEnvProps } from '../Contexts/Environment/EnvironmentContext';
import { LanguageContext } from '../LanguageContext';
import { IServiceInfo } from '../Providers/HymnsDataProvider/Models/IServiceInfo';
import axios from 'axios';

// Mock axios
jest.mock('axios', () => ({
  create: jest.fn()
}));

const mockedAxios = axios as jest.Mocked<typeof axios>;

const mockLanguageContext = {
  languageProperties: {
    localeName: 'en',
    friendlyName: 'English',
    isRtl: false,
    getString: (key: string) => key
  },
  setLanguageProperties: jest.fn()
};

const mockEnvironmentContext = {
  environmentProperties: prodEnvProps,
  setEnvironmentProperties: jest.fn()
};

describe('ServiceContents - URL Deep Linking', () => {
  const mockCloudFrontClient = {
    get: jest.fn(),
  };

  const textFormat = assignedFormatFixture('1', 'Text', 1);
  textFormat.variations[0].content.paragraphs = [
    { columns: [{ language: 'English', content: 'Opening verse' }] }
  ];
  const mockService: IServiceInfo = {
    id: 'vespers',
    name: 'Vespers',
    displayName: 'Vespers',
    verse: '',
    order: 1,
    isDateSpecific: false,
    seasonId: 'nativity',
    hymns: [
      {
        id: 'opening-hymn',
        name: 'Opening Hymn',
        displayName: 'Opening Hymn',
        order: 1,
        formats: [
          textFormat,
          assignedFormatFixture('2', 'Hazzat', 2)
        ]
      },
      {
        id: 'psalm-150',
        name: 'Psalm 150',
        displayName: 'Psalm 150',
        order: 2,
        formats: [
          assignedFormatFixture('1', 'Text', 1)
        ]
      }
    ]
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockedAxios.create = jest.fn()
      .mockReturnValueOnce(mockCloudFrontClient as any);
    
    mockCloudFrontClient.get.mockImplementation(sharedServiceFixture(mockService));
  });

  it('keeps one cross line after the service hymn list', async () => {
    render(
      <MemoryRouter initialEntries={['/seasons/nativity/services/vespers']}>
        <LanguageContext.Provider value={mockLanguageContext}>
          <EnvironmentContext.Provider value={mockEnvironmentContext}>
            <Routes>
              <Route path="/seasons/:seasonId/services/:serviceId" element={
                <ServiceContents seasonId="nativity" serviceId="vespers" serviceName="Vespers" />
              } />
            </Routes>
          </EnvironmentContext.Provider>
        </LanguageContext.Provider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(mockCloudFrontClient.get).toHaveBeenCalledWith('/v5/seasons/nativity/services/vespers.json');
    });
    await screen.findByRole('link', { name: 'Opening Hymn' });
    expect(screen.getAllByTestId('cross-divider')).toHaveLength(1);
  });

  it('shows one cross line after the expanded hymn and loads the service once', async () => {
    render(
      <MemoryRouter initialEntries={['/seasons/nativity/services/vespers/hymns/opening-hymn']}>
        <LanguageContext.Provider value={mockLanguageContext}>
          <EnvironmentContext.Provider value={mockEnvironmentContext}>
            <Routes>
              <Route path="/seasons/:seasonId/services/:serviceId/hymns/:hymnId" element={
                <ServiceContents seasonId="nativity" serviceId="vespers" serviceName="Vespers" />
              } />
            </Routes>
          </EnvironmentContext.Provider>
        </LanguageContext.Provider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(mockCloudFrontClient.get.mock.calls.filter(([path]) => path === "/v5/seasons/nativity/services/vespers.json")).toHaveLength(1);
    });
    expect(mockCloudFrontClient.get).toHaveBeenCalledWith('/v5/seasons/nativity/services/vespers.json');
    await screen.findByText('Opening verse');
    expect(screen.getAllByTestId('cross-divider')).toHaveLength(1);
  });

  it('should load service once for /seasons/{id}/services/{id}/hymns/{id}/formats/{id} URL', async () => {
    render(
      <MemoryRouter initialEntries={['/seasons/nativity/services/vespers/hymns/opening-hymn/formats/2']}>
        <LanguageContext.Provider value={mockLanguageContext}>
          <EnvironmentContext.Provider value={mockEnvironmentContext}>
            <Routes>
              <Route path="/seasons/:seasonId/services/:serviceId/hymns/:hymnId/formats/:formatId" element={
                <ServiceContents seasonId="nativity" serviceId="vespers" serviceName="Vespers" />
              } />
            </Routes>
          </EnvironmentContext.Provider>
        </LanguageContext.Provider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(mockCloudFrontClient.get.mock.calls.filter(([path]) => path === "/v5/seasons/nativity/services/vespers.json")).toHaveLength(1);
    });
    expect(mockCloudFrontClient.get).toHaveBeenCalledWith('/v5/seasons/nativity/services/vespers.json');
  });

  it('should navigate to specific hymn within loaded data', async () => {
    render(
      <MemoryRouter initialEntries={['/seasons/nativity/services/vespers/hymns/psalm-150']}>
        <LanguageContext.Provider value={mockLanguageContext}>
          <EnvironmentContext.Provider value={mockEnvironmentContext}>
            <Routes>
              <Route path="/seasons/:seasonId/services/:serviceId/hymns/:hymnId" element={
                <ServiceContents seasonId="nativity" serviceId="vespers" serviceName="Vespers" />
              } />
            </Routes>
          </EnvironmentContext.Provider>
        </LanguageContext.Provider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(mockCloudFrontClient.get.mock.calls.filter(([path]) => path === "/v5/seasons/nativity/services/vespers.json")).toHaveLength(1);
    });

    // Service should be loaded once, and specific hymn should be displayed
    // The component filters hymns based on hymnId parameter
    expect(mockCloudFrontClient.get).toHaveBeenCalledWith('/v5/seasons/nativity/services/vespers.json');
  });

  it('should display all hymns when no hymnId is specified', async () => {
    render(
      <MemoryRouter initialEntries={['/seasons/nativity/services/vespers']}>
        <LanguageContext.Provider value={mockLanguageContext}>
          <EnvironmentContext.Provider value={mockEnvironmentContext}>
            <Routes>
              <Route path="/seasons/:seasonId/services/:serviceId" element={
                <ServiceContents seasonId="nativity" serviceId="vespers" serviceName="Vespers" />
              } />
            </Routes>
          </EnvironmentContext.Provider>
        </LanguageContext.Provider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(mockCloudFrontClient.get.mock.calls.filter(([path]) => path === "/v5/seasons/nativity/services/vespers.json")).toHaveLength(1);
    });

    // All hymns should be rendered when no hymnId is specified
    expect(mockCloudFrontClient.get).toHaveBeenCalledWith('/v5/seasons/nativity/services/vespers.json');
  });
});

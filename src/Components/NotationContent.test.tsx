import { StrictMode } from 'react';
import { render, screen } from '@testing-library/react';
import NotationContent from './NotationContent';

test('both waves and the final consonant stay with ro across rerenders', () => {
    const html = '<span class="CopticFont">e</span><span class="HazzatFont">x&nbsp;</span>' +
        '<span class="CopticFont">ro</span><span class="HazzatFont">&nbsp;A A&nbsp;</span>' +
        '<span class="CopticFont">f.</span>';
    const reader = (size: number) => <StrictMode>
        <NotationContent content={html} language="en" style={{fontSize:size}} />
    </StrictMode>;
    const {rerender} = render(reader(24));
    const expected = 'ex\u00a0\u200bro\u00a0A\u00a0A\u00a0f.';
    expect(screen.getByRole('region').textContent).toBe(expected);
    rerender(reader(20));
    expect(screen.getByRole('region').textContent).toBe(expected);
});

test('protects Arabic and legacy notation while retaining hard breaks, comments and vertical text', () => {
    const html = 'فرَ<span class="HazzatAFont">ن ن</span><br>Fa<span style="font-family: Hazzat">≡ -x</span>' +
        '<p class="comment"><span class="HazzatFont">A A</span></p><span class="HazzatVFont">x x</span>';
    render(<NotationContent content={html} language="ar" style={{}} />);
    const region = screen.getByRole('region');
    expect(region.textContent).toBe('فرَن\u00a0نFa≡\u00a0-\u2060xA Ax x');
    expect(region).toContainHTML('<br>');
});

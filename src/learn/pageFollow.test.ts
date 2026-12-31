import { pageFollow } from './pageFollow';

const observer = global.ResizeObserver;
beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterAll(() => { global.ResizeObserver = observer; });

test('manual scrolling offers follow only while the visible dot is completely outside the reading area', () => {
  document.body.innerHTML = `
    <div class="learn-hymn">
      <div class="learn-header"><h2>Hymn</h2><div class="reader-tools"></div></div>
      <div class="learn-score"><span class="laser"></span></div>
      <div class="learn-dock"></div>
    </div>`;
  const laser = document.querySelector<HTMLElement>('.laser')!;
  const rect = (top: number, bottom: number) => ({ top, bottom, left: 50, right: 66 } as DOMRect);
  document.querySelector('.learn-header')!.getBoundingClientRect = () => rect(0, 60);
  document.querySelector('.learn-dock')!.getBoundingClientRect = () => rect(600, 700);
  const change = jest.fn();
  const page = pageFollow(laser.parentElement!, jest.fn(), change);
  const scroll = (top: number) => {
    laser.getBoundingClientRect = () => rect(top, top + 16);
    window.dispatchEvent(new Event('scroll'));
  };
  scroll(300);
  page.update(false);
  scroll(290);
  scroll(50);
  expect(change).not.toHaveBeenCalled();
  scroll(44);
  expect(change).toHaveBeenLastCalledWith(true);
  scroll(590);
  expect(change).toHaveBeenLastCalledWith(false);
  scroll(600);
  expect(change).toHaveBeenLastCalledWith(true);
  laser.hidden = true;
  page.update(false);
  expect(change).toHaveBeenLastCalledWith(false);
  laser.hidden = false;
  page.update(false);
  expect(change).toHaveBeenLastCalledWith(true);
  page.update(true);
  expect(change).toHaveBeenLastCalledWith(false);
  page.dispose();
  document.body.replaceChildren();
});

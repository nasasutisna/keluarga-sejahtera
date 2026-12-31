import { TestBed } from '@angular/core/testing';

import { INSTALL_DISMISSED_KEY, InstallService } from './install.service';

describe('InstallService', () => {
  const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/140 Mobile';
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1';
  const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0) Chrome/140';

  const create = (userAgent: string) => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
    return TestBed.inject(InstallService);
  };
  const offer = (outcome: 'accepted' | 'dismissed') => {
    const prompt = vi.fn(() => Promise.resolve());
    const event = new Event('beforeinstallprompt', { cancelable: true });
    window.dispatchEvent(Object.assign(event, { prompt, userChoice: Promise.resolve({ outcome }) }));
    return { event, prompt };
  };

  beforeEach(() => localStorage.removeItem(INSTALL_DISMISSED_KEY));
  afterEach(() => vi.restoreAllMocks());

  it('Android: muncul setelah browser siap, lalu membuka dialog pasang', async () => {
    const service = create(ANDROID);
    expect(service.mode()).toBeNull();
    const { prompt } = offer('accepted');
    expect(service.mode()).toBe('android');
    await service.install();
    expect(prompt).toHaveBeenCalledOnce();
    expect(service.mode()).toBeNull();
    expect(localStorage.getItem(INSTALL_DISMISSED_KEY)).toBeNull();
  });

  it('Android: menolak dialog dianggap menutup banner', async () => {
    const service = create(ANDROID);
    offer('dismissed');
    await service.install();
    expect(localStorage.getItem(INSTALL_DISMISSED_KEY)).not.toBeNull();
  });

  it('iOS: menampilkan petunjuk sampai ditutup', () => {
    const service = create(IPHONE);
    expect(service.mode()).toBe('ios');
    service.dismiss();
    expect(service.mode()).toBeNull();
  });

  it('tetap tersembunyi 14 hari setelah ditutup', () => {
    const day = 24 * 60 * 60 * 1000;
    localStorage.setItem(INSTALL_DISMISSED_KEY, String(Date.now() - 13 * day));
    expect(create(IPHONE).mode()).toBeNull();
    TestBed.resetTestingModule();
    localStorage.setItem(INSTALL_DISMISSED_KEY, String(Date.now() - 15 * day));
    expect(create(IPHONE).mode()).toBe('ios');
  });

  it('tidak mengganggu desktop', () => {
    const service = create(DESKTOP);
    expect(offer('accepted').event.defaultPrevented).toBe(false);
    expect(service.mode()).toBeNull();
  });

  it('tidak muncul kalau sudah dibuka sebagai aplikasi', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    expect(create(IPHONE).mode()).toBeNull();
  });
});

export const CONSENT_KEY = 'justalk-consent';
export const CONSENT_VERSION = 2;
type ConsentStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export class ConsentStore {
  private session: boolean | undefined;
  constructor(private readonly storage?: ConsentStorage) {}

  get voiceAllowed(): boolean {
    if (this.session !== undefined) return this.session;
    try {
      const value: unknown = JSON.parse(this.storage?.getItem(CONSENT_KEY) ?? 'null');
      return typeof value === 'object' && value !== null &&
        'version' in value && value.version === CONSENT_VERSION && 'voice' in value && value.voice === true;
    } catch { return false; }
  }

  grant(): void {
    this.session = true;
    try { this.storage?.setItem(CONSENT_KEY, JSON.stringify({ version: CONSENT_VERSION, voice: true })); }
    catch { /* 本机存储不可用时，同意只在当前页面有效。 */ }
  }

  revoke(): void {
    this.session = false;
    try { this.storage?.removeItem(CONSENT_KEY); } catch { /* 当前页面仍立即撤回。 */ }
  }
}

export function validParentAnswer(answer: string, a: number, b: number): boolean {
  return /^\d+$/.test(answer.trim()) && Number(answer) === a + b;
}

export function isWechat(userAgent: string): boolean { return /MicroMessenger/i.test(userAgent); }

export function isIpadSafari(userAgent: string, platform: string, touchPoints: number): boolean {
  const ipad = /iPad/.test(userAgent) || (platform === 'MacIntel' && touchPoints > 1);
  return ipad && /Version\/.+Safari\//.test(userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS|MicroMessenger/i.test(userAgent);
}

function browserStorage(): ConsentStorage | undefined {
  try { return typeof localStorage === 'undefined' ? undefined : localStorage; } catch { return undefined; }
}

export const consent = new ConsentStore(browserStorage());

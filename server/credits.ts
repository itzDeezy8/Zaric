import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  CreditAccountSummary,
  CreditActionKey,
  CreditPack,
  CreditTopUpRequest,
  CreditTransaction,
  PaymentMethodConfig,
  RedeemCodeEntry,
} from './types.ts';

const CREDITS_FILE = path.resolve(process.cwd(), 'data', 'ra_credits.json');

const CREDIT_SIGNING_SECRET =
  process.env.RA_SESSION_SECRET && process.env.RA_SESSION_SECRET.trim().length >= 16
    ? process.env.RA_SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const GUEST_TOKEN_PREFIX = 'ra_cred';

export const DEFAULT_ACTION_COSTS: Record<CreditActionKey, number> = {
  chat: 1,
  council: 3,
  image: 4,
  music: 5,
  video: 10,
  studio_build: 4,
  research_verify: 2,
};

export const DEFAULT_CREDIT_PACKS: CreditPack[] = [
  {
    id: 'pack_starter',
    name: 'Starter Boost',
    description: '100 AI Credits for chat, research, images & voice',
    credits: 100,
    priceCents: 499,
  },
  {
    id: 'pack_builder',
    name: 'Creator Builder',
    description: '500 AI Credits for 3D scenes, music, video & multi-mind council',
    credits: 500,
    priceCents: 1999,
    popular: true,
  },
  {
    id: 'pack_pro',
    name: 'Solar Pro Pack',
    description: '2,000 AI Credits for heavy daily creative & studio usage',
    credits: 2000,
    priceCents: 5999,
  },
];

export interface CreditActor {
  kind: 'main_admin' | 'member' | 'guest';
  accountId: string;
  email?: string;
  name?: string;
  emailVerified?: boolean;
  unlimited: boolean;
  guestToken?: string;
}

interface StoredCreditAccount extends CreditAccountSummary {
  claimedStarterGrant: boolean;
}

interface CreditLedgerSchema {
  version: number;
  settings: {
    billingEnabled: boolean;
    starterCreditsMember: number;
    starterCreditsGuest: number;
    actionCosts: Record<CreditActionKey, number>;
    packs: CreditPack[];
    paymentMethods: PaymentMethodConfig;
  };
  accounts: Record<string, StoredCreditAccount>;
  pendingEmailGrants: Record<string, { credits: number; updatedAt: string; note?: string }>;
  redeemCodes: RedeemCodeEntry[];
  topUpRequests: CreditTopUpRequest[];
  fulfilledSessionIds: string[];
  totalRevenueCents: number;
  transactions: CreditTransaction[];
}

export class InsufficientCreditsError extends Error {
  status = 402;
  code = 'INSUFFICIENT_CREDITS';
  requiredCredits: number;
  remainingCredits: number;
  actionKey: CreditActionKey;

  constructor(actionKey: CreditActionKey, requiredCredits: number, remainingCredits: number) {
    super(
      `Insufficient credits (${remainingCredits} remaining, ${requiredCredits} required for ${actionKey.replace('_', ' ')}). Purchase a credit pack or ask the Main Admin to add credits.`
    );
    this.actionKey = actionKey;
    this.requiredCredits = requiredCredits;
    this.remainingCredits = remainingCredits;
  }
}

class CreditLedgerEngine {
  private data: CreditLedgerSchema;

  constructor() {
    this.ensureDir();
    this.data = this.load();
  }

  private ensureDir() {
    const dir = path.dirname(CREDITS_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  private getDefaultData(): CreditLedgerSchema {
    return {
      version: 1,
      settings: {
        billingEnabled: false,
        starterCreditsMember: 250,
        starterCreditsGuest: 100,
        actionCosts: { ...DEFAULT_ACTION_COSTS },
        packs: DEFAULT_CREDIT_PACKS.map(p => ({ ...p })),
        paymentMethods: {
          cashAppTag: '',
          venmoHandle: '',
          paypalLink: '',
          zelleContact: '',
          instructions:
            'Send payment via Cash App, Venmo, PayPal, or Zelle, then submit your confirmation handle or redeem a code from the Owner.',
        },
      },
      accounts: {},
      pendingEmailGrants: {},
      redeemCodes: [],
      topUpRequests: [],
      fulfilledSessionIds: [],
      totalRevenueCents: 0,
      transactions: [],
    };
  }

  private load(): CreditLedgerSchema {
    try {
      if (fs.existsSync(CREDITS_FILE)) {
        const raw = fs.readFileSync(CREDITS_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        const def = this.getDefaultData();
        return {
          version: 1,
          settings: {
            billingEnabled:
              typeof parsed?.settings?.billingEnabled === 'boolean'
                ? parsed.settings.billingEnabled
                : def.settings.billingEnabled,
            starterCreditsMember:
              typeof parsed?.settings?.starterCreditsMember === 'number'
                ? parsed.settings.starterCreditsMember
                : def.settings.starterCreditsMember,
            starterCreditsGuest:
              typeof parsed?.settings?.starterCreditsGuest === 'number'
                ? parsed.settings.starterCreditsGuest
                : def.settings.starterCreditsGuest,
            actionCosts: {
              ...def.settings.actionCosts,
              ...(parsed?.settings?.actionCosts || {}),
            },
            packs:
              Array.isArray(parsed?.settings?.packs) && parsed.settings.packs.length > 0
                ? parsed.settings.packs
                : def.settings.packs,
            paymentMethods: {
              ...def.settings.paymentMethods,
              ...(parsed?.settings?.paymentMethods || {}),
            },
          },
          accounts: parsed?.accounts && typeof parsed.accounts === 'object' ? parsed.accounts : {},
          pendingEmailGrants:
            parsed?.pendingEmailGrants && typeof parsed.pendingEmailGrants === 'object'
              ? parsed.pendingEmailGrants
              : {},
          redeemCodes: Array.isArray(parsed?.redeemCodes) ? parsed.redeemCodes : [],
          topUpRequests: Array.isArray(parsed?.topUpRequests) ? parsed.topUpRequests : [],
          fulfilledSessionIds: Array.isArray(parsed?.fulfilledSessionIds)
            ? parsed.fulfilledSessionIds
            : [],
          totalRevenueCents:
            typeof parsed?.totalRevenueCents === 'number' ? parsed.totalRevenueCents : 0,
          transactions: Array.isArray(parsed?.transactions) ? parsed.transactions : [],
        };
      }
    } catch (err: any) {
      console.warn('[Credits] Failed to load ledger, initializing fresh:', err?.message);
    }
    return this.getDefaultData();
  }

  private save() {
    this.ensureDir();
    const tmp = `${CREDITS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf-8');
    fs.renameSync(tmp, CREDITS_FILE);
  }

  private signGuestId(guestId: string): string {
    return crypto
      .createHmac('sha256', CREDIT_SIGNING_SECRET)
      .update(guestId)
      .digest('base64url');
  }

  public issueGuestCreditToken(): { guestId: string; token: string } {
    const guestId = `g_${crypto.randomBytes(10).toString('hex')}`;
    const sig = this.signGuestId(guestId);
    return {
      guestId,
      token: `${GUEST_TOKEN_PREFIX}.${guestId}.${sig}`,
    };
  }

  public verifyGuestCreditToken(token?: string): string | null {
    const clean = (token || '').trim();
    if (!clean.startsWith(`${GUEST_TOKEN_PREFIX}.`)) return null;
    const parts = clean.split('.');
    if (parts.length !== 3) return null;
    const [, guestId, sig] = parts;
    if (!guestId || !sig || !/^g_[a-f0-9]{20}$/.test(guestId)) return null;

    try {
      const expected = this.signGuestId(guestId);
      const a = Buffer.from(sig, 'utf8');
      const b = Buffer.from(expected, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return null;
      }
      return guestId;
    } catch {
      return null;
    }
  }

  public resolveMemberOrGuestActor(params: {
    firebaseUser?: { uid: string; email?: string; name?: string; emailVerified?: boolean } | null;
    guestToken?: string;
  }): CreditActor {
    if (params.firebaseUser?.uid) {
      return {
        kind: 'member',
        accountId: `fb:${params.firebaseUser.uid}`,
        email: params.firebaseUser.email?.trim().toLowerCase(),
        name: params.firebaseUser.name,
        emailVerified: Boolean(params.firebaseUser.emailVerified),
        unlimited: false,
      };
    }

    const existingGuestId = this.verifyGuestCreditToken(params.guestToken);
    if (existingGuestId) {
      return {
        kind: 'guest',
        accountId: `guest:${existingGuestId}`,
        unlimited: false,
        guestToken: params.guestToken!.trim(),
      };
    }

    const issued = this.issueGuestCreditToken();
    return {
      kind: 'guest',
      accountId: `guest:${issued.guestId}`,
      unlimited: false,
      guestToken: issued.token,
    };
  }

  private ensureAccount(actor: CreditActor): StoredCreditAccount {
    if (actor.unlimited) {
      throw new Error('Main Admin does not use metered credit accounts.');
    }

    const now = new Date().toISOString();
    let acc = this.data.accounts[actor.accountId];
    let dirty = false;

    if (!acc) {
      const starter =
        actor.kind === 'member'
          ? this.data.settings.starterCreditsMember
          : this.data.settings.starterCreditsGuest;

      acc = {
        accountId: actor.accountId,
        kind: actor.kind,
        email: actor.email,
        name: actor.name,
        balance: starter,
        totalPurchasedCredits: 0,
        totalSpentCredits: 0,
        claimedStarterGrant: true,
        createdAt: now,
        updatedAt: now,
      };
      this.data.accounts[actor.accountId] = acc;
      if (starter > 0) {
        this.recordTransaction({
          accountId: acc.accountId,
          email: acc.email,
          type: 'starter_grant',
          creditsDelta: starter,
          balanceAfter: acc.balance,
          description: `Welcome ${actor.kind === 'member' ? 'member' : 'guest'} starter credits`,
        });
      }
      dirty = true;
    } else {
      if (actor.email && acc.email !== actor.email) {
        acc.email = actor.email;
        acc.updatedAt = now;
        dirty = true;
      }
      if (actor.name && acc.name !== actor.name) {
        acc.name = actor.name;
        acc.updatedAt = now;
        dirty = true;
      }
    }

    // Auto-claim any pending pre-grants created by Main Admin for this verified email
    if (actor.email && actor.emailVerified && this.data.pendingEmailGrants[actor.email]) {
      const pending = this.data.pendingEmailGrants[actor.email];
      if (pending && pending.credits !== 0) {
        acc.balance = Math.max(0, acc.balance + pending.credits);
        acc.updatedAt = now;
        this.recordTransaction({
          accountId: acc.accountId,
          email: acc.email,
          type: 'admin_grant',
          creditsDelta: pending.credits,
          balanceAfter: acc.balance,
          description: pending.note || `Admin credit grant claimed for ${actor.email}`,
        });
      }
      delete this.data.pendingEmailGrants[actor.email];
      dirty = true;
    }

    if (dirty) {
      this.save();
    }

    return acc;
  }

  private recordTransaction(tx: Omit<CreditTransaction, 'id' | 'createdAt'>): CreditTransaction {
    const entry: CreditTransaction = {
      id: `tx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      createdAt: new Date().toISOString(),
      ...tx,
    };
    this.data.transactions.unshift(entry);
    this.data.transactions = this.data.transactions.slice(0, 500);
    return entry;
  }

  public getWalletState(actor: CreditActor) {
    const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
    const billingEnabled = Boolean(this.data.settings.billingEnabled);
    if (actor.unlimited) {
      return {
        role: 'main_admin' as const,
        unlimited: true,
        billingEnabled,
        accountId: actor.accountId,
        email: actor.email || null,
        name: actor.name || 'Owner Admin',
        balance: null,
        stripeConfigured,
        paymentMethods: { ...this.data.settings.paymentMethods },
        actionCosts: { ...this.data.settings.actionCosts },
        packs: this.data.settings.packs.map(p => ({ ...p })),
        recentTransactions: this.data.transactions.slice(0, 20),
        myTopUpRequests: this.data.topUpRequests.slice(0, 20),
      };
    }

    const acc = this.ensureAccount(actor);
    const recentTransactions = this.data.transactions
      .filter(t => t.accountId === acc.accountId)
      .slice(0, 25);
    const myTopUpRequests = this.data.topUpRequests
      .filter(r => r.accountId === acc.accountId)
      .slice(0, 15);

    return {
      role: actor.kind,
      unlimited: false,
      billingEnabled,
      accountId: acc.accountId,
      email: acc.email || null,
      name: acc.name || null,
      balance: acc.balance,
      guestToken: actor.guestToken,
      stripeConfigured,
      paymentMethods: { ...this.data.settings.paymentMethods },
      actionCosts: { ...this.data.settings.actionCosts },
      packs: this.data.settings.packs.map(p => ({ ...p })),
      recentTransactions,
      myTopUpRequests,
    };
  }

  public getActionCost(actionKey: CreditActionKey): number {
    const cost = this.data.settings.actionCosts[actionKey];
    return typeof cost === 'number' && cost >= 0 ? cost : DEFAULT_ACTION_COSTS[actionKey] || 1;
  }

  public chargeCredits(
    actor: CreditActor,
    actionKey: CreditActionKey,
    description: string
  ): { charged: number; remaining: number | null; txId?: string } {
    if (actor.unlimited) {
      return { charged: 0, remaining: null };
    }

    const acc = this.ensureAccount(actor);
    if (!this.data.settings.billingEnabled) {
      return { charged: 0, remaining: acc.balance };
    }
    const cost = this.getActionCost(actionKey);
    if (cost <= 0) {
      return { charged: 0, remaining: acc.balance };
    }

    if (acc.balance < cost) {
      throw new InsufficientCreditsError(actionKey, cost, acc.balance);
    }

    acc.balance -= cost;
    acc.totalSpentCredits += cost;
    acc.updatedAt = new Date().toISOString();

    const tx = this.recordTransaction({
      accountId: acc.accountId,
      email: acc.email,
      type: 'usage',
      actionKey,
      creditsDelta: -cost,
      balanceAfter: acc.balance,
      description,
    });
    this.save();

    return { charged: cost, remaining: acc.balance, txId: tx.id };
  }

  public refundCredits(
    actor: CreditActor,
    amount: number,
    actionKey: CreditActionKey,
    reason: string
  ): void {
    if (actor.unlimited || amount <= 0) return;
    const acc = this.data.accounts[actor.accountId];
    if (!acc) return;

    acc.balance += amount;
    acc.totalSpentCredits = Math.max(0, acc.totalSpentCredits - amount);
    acc.updatedAt = new Date().toISOString();
    this.recordTransaction({
      accountId: acc.accountId,
      email: acc.email,
      type: 'refund',
      actionKey,
      creditsDelta: amount,
      balanceAfter: acc.balance,
      description: `Refunded after upstream error: ${reason}`,
    });
    this.save();
  }

  public getPackById(packId: string): CreditPack | undefined {
    return this.data.settings.packs.find(p => p.id === packId);
  }

  public fulfillStripePurchase(params: {
    sessionId: string;
    accountId: string;
    packId: string;
    credits: number;
    amountCents: number;
    customerEmail?: string | null;
  }): { alreadyFulfilled: boolean; balance: number; transaction?: CreditTransaction } {
    if (this.data.fulfilledSessionIds.includes(params.sessionId)) {
      const existingAcc = this.data.accounts[params.accountId];
      return {
        alreadyFulfilled: true,
        balance: existingAcc?.balance ?? 0,
      };
    }

    const now = new Date().toISOString();
    let acc = this.data.accounts[params.accountId];
    if (!acc) {
      acc = {
        accountId: params.accountId,
        kind: params.accountId.startsWith('fb:') ? 'member' : 'guest',
        email: params.customerEmail?.trim().toLowerCase() || undefined,
        balance: 0,
        totalPurchasedCredits: 0,
        totalSpentCredits: 0,
        claimedStarterGrant: true,
        createdAt: now,
        updatedAt: now,
      };
      this.data.accounts[params.accountId] = acc;
    }

    acc.balance += params.credits;
    acc.totalPurchasedCredits += params.credits;
    acc.updatedAt = now;
    if (!acc.email && params.customerEmail) {
      acc.email = params.customerEmail.trim().toLowerCase();
    }

    this.data.fulfilledSessionIds.push(params.sessionId);
    if (this.data.fulfilledSessionIds.length > 5000) {
      this.data.fulfilledSessionIds = this.data.fulfilledSessionIds.slice(-4000);
    }

    this.data.totalRevenueCents += Math.max(0, params.amountCents);
    const pack = this.getPackById(params.packId);

    const tx = this.recordTransaction({
      accountId: acc.accountId,
      email: acc.email,
      type: 'purchase',
      creditsDelta: params.credits,
      balanceAfter: acc.balance,
      amountCents: params.amountCents,
      stripeSessionId: params.sessionId,
      description: `Purchased ${pack?.name || params.packId} (+${params.credits} credits)`,
    });

    this.save();
    return { alreadyFulfilled: false, balance: acc.balance, transaction: tx };
  }

  public adminGrantCredits(params: {
    targetAccountOrEmail: string;
    creditsDelta: number;
    note?: string;
  }): {
    appliedImmediately: boolean;
    account?: CreditAccountSummary;
    pendingEmail?: string;
    newBalance?: number;
  } {
    const rawTarget = (params.targetAccountOrEmail || '').trim();
    if (!rawTarget) {
      throw new Error('Enter a user email address or account ID.');
    }
    const delta = Math.trunc(Number(params.creditsDelta));
    if (!Number.isFinite(delta) || delta === 0) {
      throw new Error('Credit adjustment must be a non-zero integer.');
    }

    const lowerTarget = rawTarget.toLowerCase();
    let targetAccount = this.data.accounts[rawTarget];

    if (!targetAccount && lowerTarget.includes('@')) {
      targetAccount = Object.values(this.data.accounts).find(
        a => a.email?.toLowerCase() === lowerTarget
      )!;
    }

    if (targetAccount) {
      targetAccount.balance = Math.max(0, targetAccount.balance + delta);
      targetAccount.updatedAt = new Date().toISOString();
      this.recordTransaction({
        accountId: targetAccount.accountId,
        email: targetAccount.email,
        type: 'admin_grant',
        creditsDelta: delta,
        balanceAfter: targetAccount.balance,
        description: params.note?.trim() || `Owner Admin adjustment (${delta > 0 ? `+${delta}` : delta} credits)`,
      });
      this.save();
      return {
        appliedImmediately: true,
        account: targetAccount,
        newBalance: targetAccount.balance,
      };
    }

    if (lowerTarget.includes('@')) {
      const prev = this.data.pendingEmailGrants[lowerTarget]?.credits || 0;
      const next = Math.max(0, prev + delta);
      this.data.pendingEmailGrants[lowerTarget] = {
        credits: next,
        updatedAt: new Date().toISOString(),
        note: params.note?.trim(),
      };
      this.save();
      return {
        appliedImmediately: false,
        pendingEmail: lowerTarget,
        newBalance: next,
      };
    }

    throw new Error(`No account found matching '${rawTarget}'. Enter their signed-in email or account ID.`);
  }

  public submitTopUpRequest(params: {
    actor: CreditActor;
    packId: string;
    paymentMethod: string;
    paymentReference: string;
  }): CreditTopUpRequest {
    const pack = this.getPackById(params.packId);
    if (!pack) {
      throw new Error('Select a valid credit pack.');
    }
    const cleanRef = (params.paymentReference || '').trim();
    if (cleanRef.length < 2) {
      throw new Error('Enter your Cash App / Venmo / PayPal / Zelle sender name or confirmation note.');
    }
    const acc = this.ensureAccount(params.actor);
    const reqItem: CreditTopUpRequest = {
      id: `topup_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      accountId: acc.accountId,
      email: acc.email,
      packId: pack.id,
      packName: pack.name,
      credits: pack.credits,
      priceCents: pack.priceCents,
      paymentMethod: String(params.paymentMethod || 'Direct Payment').trim().slice(0, 40),
      paymentReference: cleanRef.slice(0, 140),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    this.data.topUpRequests.unshift(reqItem);
    this.data.topUpRequests = this.data.topUpRequests.slice(0, 200);
    this.save();
    return reqItem;
  }

  public adminResolveTopUpRequest(requestId: string, approve: boolean): CreditTopUpRequest {
    const reqItem = this.data.topUpRequests.find(r => r.id === requestId);
    if (!reqItem) {
      throw new Error('Top-up request not found.');
    }
    if (reqItem.status !== 'pending') {
      return reqItem;
    }

    reqItem.resolvedAt = new Date().toISOString();
    if (!approve) {
      reqItem.status = 'rejected';
      this.save();
      return reqItem;
    }

    reqItem.status = 'approved';
    const acc = this.data.accounts[reqItem.accountId];
    if (acc) {
      acc.balance += reqItem.credits;
      acc.totalPurchasedCredits += reqItem.credits;
      acc.updatedAt = reqItem.resolvedAt;
      this.data.totalRevenueCents += Math.max(0, reqItem.priceCents);
      this.recordTransaction({
        accountId: acc.accountId,
        email: acc.email,
        type: 'purchase',
        creditsDelta: reqItem.credits,
        balanceAfter: acc.balance,
        amountCents: reqItem.priceCents,
        description: `Approved ${reqItem.paymentMethod} (${reqItem.packName})`,
      });
    }
    this.save();
    return reqItem;
  }

  public adminCreateRedeemCode(params: {
    credits: number;
    priceCents?: number;
    label?: string;
  }): RedeemCodeEntry {
    const credits = Math.max(1, Math.trunc(Number(params.credits) || 100));
    const priceCents = Math.max(0, Math.trunc(Number(params.priceCents) || 0));
    const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
    const code = `RA-${credits}-${rand.slice(0, 4)}-${rand.slice(4, 8)}`;

    const entry: RedeemCodeEntry = {
      code,
      credits,
      priceCents,
      label: String(params.label || `${credits} Credits Pass`).trim().slice(0, 60),
      createdAt: new Date().toISOString(),
    };
    this.data.redeemCodes.unshift(entry);
    this.data.redeemCodes = this.data.redeemCodes.slice(0, 300);
    this.save();
    return entry;
  }

  public redeemCode(actor: CreditActor, rawCode: string): {
    creditsAdded: number;
    newBalance: number;
    code: string;
  } {
    if (actor.unlimited) {
      throw new Error('Owner Admin already has unlimited credits.');
    }
    const cleanCode = (rawCode || '').trim().toUpperCase();
    if (!cleanCode) {
      throw new Error('Enter a redeem code.');
    }
    const entry = this.data.redeemCodes.find(c => c.code.toUpperCase() === cleanCode);
    if (!entry) {
      throw new Error('Invalid redeem code.');
    }
    if (entry.redeemedAt) {
      throw new Error('This redeem code has already been used.');
    }

    const acc = this.ensureAccount(actor);
    const now = new Date().toISOString();
    entry.redeemedAt = now;
    entry.redeemedByAccountId = acc.accountId;
    entry.redeemedByEmail = acc.email;

    acc.balance += entry.credits;
    acc.totalPurchasedCredits += entry.credits;
    acc.updatedAt = now;
    if (entry.priceCents > 0) {
      this.data.totalRevenueCents += entry.priceCents;
    }

    this.recordTransaction({
      accountId: acc.accountId,
      email: acc.email,
      type: 'purchase',
      creditsDelta: entry.credits,
      balanceAfter: acc.balance,
      amountCents: entry.priceCents || undefined,
      description: `Redeemed code ${entry.code} (${entry.label})`,
    });

    this.save();
    return {
      creditsAdded: entry.credits,
      newBalance: acc.balance,
      code: entry.code,
    };
  }

  public adminUpdateConfig(params: {
    billingEnabled?: boolean;
    starterCreditsMember?: number;
    starterCreditsGuest?: number;
    actionCosts?: Partial<Record<CreditActionKey, number>>;
    packs?: CreditPack[];
    paymentMethods?: PaymentMethodConfig;
  }) {
    if (typeof params.billingEnabled === 'boolean') {
      this.data.settings.billingEnabled = params.billingEnabled;
    }
    if (typeof params.starterCreditsMember === 'number' && params.starterCreditsMember >= 0) {
      this.data.settings.starterCreditsMember = Math.trunc(params.starterCreditsMember);
    }
    if (typeof params.starterCreditsGuest === 'number' && params.starterCreditsGuest >= 0) {
      this.data.settings.starterCreditsGuest = Math.trunc(params.starterCreditsGuest);
    }
    if (params.actionCosts && typeof params.actionCosts === 'object') {
      for (const key of Object.keys(DEFAULT_ACTION_COSTS) as CreditActionKey[]) {
        const val = params.actionCosts[key];
        if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
          this.data.settings.actionCosts[key] = Math.trunc(val);
        }
      }
    }
    if (params.paymentMethods && typeof params.paymentMethods === 'object') {
      this.data.settings.paymentMethods = {
        cashAppTag: String(params.paymentMethods.cashAppTag || '').trim().slice(0, 60),
        venmoHandle: String(params.paymentMethods.venmoHandle || '').trim().slice(0, 60),
        paypalLink: String(params.paymentMethods.paypalLink || '').trim().slice(0, 140),
        zelleContact: String(params.paymentMethods.zelleContact || '').trim().slice(0, 100),
        instructions: String(params.paymentMethods.instructions || '').trim().slice(0, 260),
      };
    }
    if (Array.isArray(params.packs) && params.packs.length > 0) {
      const cleanedPacks: CreditPack[] = [];
      for (const p of params.packs.slice(0, 6)) {
        if (!p?.id || !p?.name) continue;
        const credits = Math.max(1, Math.trunc(Number(p.credits) || 100));
        const priceCents = Math.max(50, Math.trunc(Number(p.priceCents) || 499));
        cleanedPacks.push({
          id: String(p.id).trim(),
          name: String(p.name).trim().slice(0, 48),
          description: String(p.description || `${credits} AI Credits`).trim().slice(0, 120),
          credits,
          priceCents,
          popular: Boolean(p.popular),
        });
      }
      if (cleanedPacks.length > 0) {
        this.data.settings.packs = cleanedPacks;
      }
    }
    this.save();
    return this.data.settings;
  }

  public getAdminOverview() {
    const accounts = Object.values(this.data.accounts).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    const totalPurchasedCredits = accounts.reduce((sum, a) => sum + a.totalPurchasedCredits, 0);
    const totalSpentCredits = accounts.reduce((sum, a) => sum + a.totalSpentCredits, 0);

    return {
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
      stripeWebhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim()),
      totalRevenueCents: this.data.totalRevenueCents,
      totalAccounts: accounts.length,
      memberAccounts: accounts.filter(a => a.kind === 'member').length,
      guestAccounts: accounts.filter(a => a.kind === 'guest').length,
      totalPurchasedCredits,
      totalSpentCredits,
      accounts: accounts.slice(0, 100),
      pendingEmailGrants: this.data.pendingEmailGrants,
      redeemCodes: this.data.redeemCodes.slice(0, 60),
      topUpRequests: this.data.topUpRequests.slice(0, 60),
      settings: this.data.settings,
      recentTransactions: this.data.transactions.slice(0, 60),
    };
  }
}

export const creditLedger = new CreditLedgerEngine();

export function verifyStripeWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string,
  webhookSecret: string
): boolean {
  if (!signatureHeader || !webhookSecret) return false;
  const parts = signatureHeader.split(',').map(s => s.trim());
  let timestamp = '';
  const signatures: string[] = [];

  for (const part of parts) {
    const [k, v] = part.split('=');
    if (k === 't' && v) timestamp = v;
    if (k === 'v1' && v) signatures.push(v);
  }
  if (!timestamp || signatures.length === 0) return false;

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 300) {
    return false;
  }

  const payload = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;
  const signedPayload = `${timestamp}.${payload}`;
  const expectedSig = crypto
    .createHmac('sha256', webhookSecret.trim())
    .update(signedPayload, 'utf8')
    .digest('hex');

  const expectedBuf = Buffer.from(expectedSig, 'hex');
  return signatures.some(sig => {
    try {
      const sigBuf = Buffer.from(sig, 'hex');
      return sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf);
    } catch {
      return false;
    }
  });
}

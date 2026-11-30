import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Coins,
  Copy,
  CreditCard,
  DollarSign,
  Gift,
  Infinity as InfinityIcon,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api.js';
import {
  CreditAccountSummary,
  CreditActionKey,
  CreditPack,
  CreditTopUpRequest,
  CreditTransaction,
  CreditWalletState,
  PaymentMethodConfig,
  RedeemCodeEntry,
} from '../types.js';

interface CreditsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAdmin: boolean;
  wallet: CreditWalletState | null;
  exhaustedNotice?: string | null;
  onWalletUpdated: (wallet: CreditWalletState) => void;
  onOpenSignIn: () => void;
}

const ACTION_LABELS: Record<CreditActionKey, string> = {
  chat: 'Ra Chat / Voice / Creative Draft',
  research_verify: 'Multi-Perspective Research Verify',
  council: '3-Mind Adversarial Council',
  image: 'Image Generation / Scene Frame',
  studio_build: '3D Scene / App Forge / Market Plan',
  music: 'Lyria Music / Soundtrack',
  video: 'Video Animation',
};

export const CreditsModal: React.FC<CreditsModalProps> = ({
  isOpen,
  onClose,
  isAdmin,
  wallet,
  exhaustedNotice,
  onWalletUpdated,
  onOpenSignIn,
}) => {
  const [activeTab, setActiveTab] = useState<'wallet' | 'admin'>(isAdmin ? 'admin' : 'wallet');
  const [redeemCodeInput, setRedeemCodeInput] = useState('');
  const [selectedPackId, setSelectedPackId] = useState('pack_builder');
  const [paymentMethod, setPaymentMethod] = useState('Cash App');
  const [paymentRef, setPaymentRef] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );

  // Admin state
  const [adminLoading, setAdminLoading] = useState(false);
  const [overview, setOverview] = useState<{
    stripeConfigured: boolean;
    totalRevenueCents: number;
    totalAccounts: number;
    memberAccounts: number;
    guestAccounts: number;
    totalPurchasedCredits: number;
    totalSpentCredits: number;
    accounts: CreditAccountSummary[];
    redeemCodes: RedeemCodeEntry[];
    topUpRequests: CreditTopUpRequest[];
    recentTransactions: CreditTransaction[];
    settings: {
      billingEnabled: boolean;
      starterCreditsMember: number;
      starterCreditsGuest: number;
      actionCosts: Record<CreditActionKey, number>;
      packs: CreditPack[];
      paymentMethods: PaymentMethodConfig;
    };
  } | null>(null);

  const [grantTarget, setGrantTarget] = useState('');
  const [grantAmount, setGrantAmount] = useState('250');
  const [grantNote, setGrantNote] = useState('');

  const [newCodeCredits, setNewCodeCredits] = useState('500');
  const [newCodePriceUsd, setNewCodePriceUsd] = useState('19.99');
  const [newCodeLabel, setNewCodeLabel] = useState('Creator 500 Pass');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [pmForm, setPmForm] = useState<PaymentMethodConfig>({
    cashAppTag: '',
    venmoHandle: '',
    paypalLink: '',
    zelleContact: '',
    instructions: '',
  });
  const [starterMemberInput, setStarterMemberInput] = useState('25');
  const [starterGuestInput, setStarterGuestInput] = useState('10');
  const [costInputs, setCostInputs] = useState<Record<CreditActionKey, number>>({
    chat: 1,
    council: 3,
    image: 4,
    music: 5,
    video: 10,
    studio_build: 4,
    research_verify: 2,
  });

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(isAdmin ? 'admin' : 'wallet');
    setFeedback(null);
    refreshWallet();
    if (isAdmin) {
      loadAdminOverview();
    }
  }, [isOpen, isAdmin]);

  const refreshWallet = async () => {
    try {
      const res = await api.getCreditWallet();
      if (res.wallet) onWalletUpdated(res.wallet);
    } catch {
      // ignore transient
    }
  };

  const loadAdminOverview = async () => {
    setAdminLoading(true);
    try {
      const res = await api.getAdminCreditOverview();
      setOverview(res);
      setPmForm({
        cashAppTag: res.settings.paymentMethods?.cashAppTag || '',
        venmoHandle: res.settings.paymentMethods?.venmoHandle || '',
        paypalLink: res.settings.paymentMethods?.paypalLink || '',
        zelleContact: res.settings.paymentMethods?.zelleContact || '',
        instructions: res.settings.paymentMethods?.instructions || '',
      });
      setStarterMemberInput(String(res.settings.starterCreditsMember));
      setStarterGuestInput(String(res.settings.starterCreditsGuest));
      setCostInputs({ ...res.settings.actionCosts });
    } catch (err: any) {
      setFeedback({ kind: 'error', text: err?.message || 'Failed to load monetization overview.' });
    } finally {
      setAdminLoading(false);
    }
  };

  const handleRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!redeemCodeInput.trim()) return;
    setBusyAction('redeem');
    setFeedback(null);
    try {
      const res = await api.redeemCreditCode(redeemCodeInput.trim());
      onWalletUpdated(res.wallet);
      setRedeemCodeInput('');
      setFeedback({
        kind: 'success',
        text: `Added +${res.creditsAdded} credits! Your balance is now ${res.newBalance} credits.`,
      });
    } catch (err: any) {
      setFeedback({ kind: 'error', text: err?.message || 'Invalid code.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmitTopUpRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('topup');
    setFeedback(null);
    try {
      const res = await api.requestCreditTopUp({
        packId: selectedPackId,
        paymentMethod,
        paymentReference: paymentRef,
      });
      onWalletUpdated(res.wallet);
      setPaymentRef('');
      setFeedback({
        kind: 'success',
        text: `Request sent for ${res.request.credits} credits. Once the Owner confirms payment, your balance updates automatically.`,
      });
    } catch (err: any) {
      setFeedback({ kind: 'error', text: err?.message || 'Could not submit payment request.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleStripeCheckout = async (packId: string) => {
    setBusyAction(`stripe:${packId}`);
    setFeedback(null);
    try {
      const res = await api.createCreditCheckout(packId);
      if (res.url) {
        window.location.href = res.url;
      }
    } catch (err: any) {
      setFeedback({ kind: 'error', text: err?.message || 'Could not start Stripe checkout.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleGrantCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('grant');
    setFeedback(null);
    try {
      const delta = Number(grantAmount);
      const res = await api.adminGrantCredits({
        targetAccountOrEmail: grantTarget.trim(),
        creditsDelta: delta,
        note: grantNote.trim() || undefined,
      });
      setFeedback({
        kind: 'success',
        text: res.appliedImmediately
          ? `Updated ${grantTarget} (${delta >= 0 ? `+${delta}` : delta} cr). New balance: ${res.newBalance}.`
          : `Saved pending credit grant for ${res.pendingEmail} (+${res.newBalance} cr). Auto-claims on sign-in.`,
      });
      setGrantTarget('');
      setGrantNote('');
      await loadAdminOverview();
    } catch (err: any) {
      setFeedback({ kind: 'error', text: err?.message || 'Could not grant credits.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('create_code');
    setFeedback(null);
    try {
      const cents = Math.round((parseFloat(newCodePriceUsd) || 0) * 100);
      const res = await api.adminCreateRedeemCode({
        credits: Number(newCodeCredits),
        priceCents: cents,
        label: newCodeLabel.trim() || undefined,
      });
      setFeedback({
        kind: 'success',
        text: `Generated code ${res.entry.code} (+${res.entry.credits} credits). Copy and send to buyer.`,
      });
      await loadAdminOverview();
    } catch (err: any) {
      setFeedback({ kind: 'error', text: err?.message || 'Could not generate code.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleResolveTopUp = async (id: string, approve: boolean) => {
    setBusyAction(`resolve:${id}`);
    setFeedback(null);
    try {
      await api.adminResolveTopUpRequest(id, approve);
      setFeedback({
        kind: approve ? 'success' : 'info',
        text: approve ? 'Approved payment and credited user account.' : 'Marked request rejected.',
      });
      await loadAdminOverview();
    } catch (err: any) {
      setFeedback({ kind: 'error', text: err?.message || 'Action failed.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleBillingEnabled = async () => {
    const nextEnabled = !(overview?.settings?.billingEnabled ?? wallet?.billingEnabled ?? false);
    setBusyAction('toggle_billing');
    setFeedback(null);
    try {
      await api.adminUpdateCreditConfig({ billingEnabled: nextEnabled });
      await Promise.all([refreshWallet(), loadAdminOverview()]);
      setFeedback({
        kind: 'success',
        text: nextEnabled
          ? 'Credit charges turned ON. Non-admin users now spend credits and can top up without Stripe via Cash App, Venmo, PayPal, Zelle, or Redeem Codes.'
          : 'Credit charges PAUSED. Regular users can use Ra freely right now without running out of credits.',
      });
    } catch (err: any) {
      setFeedback({ kind: 'error', text: err?.message || 'Could not toggle billing mode.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveAdminSettings = async () => {
    setBusyAction('save_settings');
    setFeedback(null);
    try {
      await api.adminUpdateCreditConfig({
        starterCreditsMember: Number(starterMemberInput),
        starterCreditsGuest: Number(starterGuestInput),
        actionCosts: costInputs,
        paymentMethods: pmForm,
      });
      await refreshWallet();
      await loadAdminOverview();
      setFeedback({
        kind: 'success',
        text: 'Saved payment handles, starter grants, and credit prices.',
      });
    } catch (err: any) {
      setFeedback({ kind: 'error', text: err?.message || 'Could not save settings.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  if (!isOpen) return null;

  const pm = wallet?.paymentMethods || {};
  const hasDirectHandles = Boolean(
    pm.cashAppTag || pm.venmoHandle || pm.paypalLink || pm.zelleContact
  );
  const packs = wallet?.packs || [];
  const pendingRequests = (overview?.topUpRequests || []).filter(r => r.status === 'pending');

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-[#101018] border border-[#28283a] rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#222232] bg-[#0b0b12] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0">
              <Coins className="w-4 h-4 text-amber-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-zinc-100 font-solar truncate">
                {isAdmin ? 'Ra Credits & Owner Monetization' : 'Ra AI Credits & Top-Up'}
              </h2>
              <p className="text-[11px] text-zinc-400 truncate">
                {isAdmin
                  ? 'Owner Admin has unlimited free usage · Earn & manage credits from regular users'
                  : wallet?.email
                  ? `Signed in: ${wallet.email}`
                  : 'Guest Session · Sign in to sync credits across devices'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <div className="inline-flex rounded-xl bg-[#07070c] border border-[#252538] p-0.5 text-[11px]">
                <button
                  onClick={() => setActiveTab('admin')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                    activeTab === 'admin'
                      ? 'bg-amber-500 text-black font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Admin Console
                </button>
                <button
                  onClick={() => setActiveTab('wallet')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                    activeTab === 'wallet'
                      ? 'bg-amber-500 text-black font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  User Storefront
                </button>
              </div>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1a1a28] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {exhaustedNotice && !isAdmin && (
            <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/40 text-xs text-amber-200 flex items-center justify-between gap-3">
              <span>{exhaustedNotice}</span>
              {!wallet?.email && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenSignIn();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 text-black font-semibold text-[11px] shrink-0 cursor-pointer"
                >
                  Sign In
                </button>
              )}
            </div>
          )}

          {feedback && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                feedback.kind === 'success'
                  ? 'bg-emerald-950/35 border-emerald-700/50 text-emerald-200'
                  : feedback.kind === 'error'
                  ? 'bg-red-950/35 border-red-700/50 text-red-200'
                  : 'bg-amber-950/30 border-amber-600/40 text-amber-200'
              }`}
            >
              <span>{feedback.text}</span>
              <button onClick={() => setFeedback(null)} className="text-zinc-400 hover:text-white cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* OWNER ADMIN MONETIZATION CONSOLE */}
          {isAdmin && activeTab === 'admin' && (
            <div className="space-y-5">
              {/* 1-Click Credit Billing Toggle (No Stripe Required) */}
              {(() => {
                const billingOn = Boolean(overview?.settings?.billingEnabled ?? wallet?.billingEnabled);
                return (
                  <div
                    className={`rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      billingOn
                        ? 'bg-emerald-950/25 border-emerald-700/50'
                        : 'bg-[#141420] border-amber-500/40'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-zinc-100 flex items-center gap-2">
                        <span>
                          {billingOn
                            ? 'Credit Charges: ACTIVE (No Stripe Required)'
                            : 'Credit Charges: PAUSED (Free Open Mode)'}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-300 leading-relaxed">
                        {billingOn
                          ? 'Regular users spend credits per AI action and pay via your Cash App, Venmo, PayPal, Zelle, or Redeem Codes.'
                          : 'Users can use Ra freely right now while you set up payments. No Stripe account is ever required — turn charges on anytime you want.'}
                      </p>
                    </div>
                    <button
                      onClick={handleToggleBillingEnabled}
                      disabled={busyAction === 'toggle_billing'}
                      className={`px-4 py-2 rounded-xl font-semibold text-xs shrink-0 transition cursor-pointer disabled:opacity-50 ${
                        billingOn
                          ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-600'
                          : 'bg-emerald-500 hover:bg-emerald-400 text-black'
                      }`}
                    >
                      {busyAction === 'toggle_billing'
                        ? 'Updating...'
                        : billingOn
                        ? 'Pause Charges (Free Mode)'
                        : 'Turn On Credit Charges'}
                    </button>
                  </div>
                );
              })()}

              {/* Top Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-[#0b0b12] border border-[#222232] rounded-xl p-3">
                  <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-emerald-400" /> Earnings Logged
                  </div>
                  <div className="text-lg font-bold text-emerald-300 mt-1 font-mono">
                    ${((overview?.totalRevenueCents || 0) / 100).toFixed(2)}
                  </div>
                </div>
                <div className="bg-[#0b0b12] border border-[#222232] rounded-xl p-3">
                  <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-amber-400" /> Non-Admin Users
                  </div>
                  <div className="text-lg font-bold text-zinc-100 mt-1 font-mono">
                    {overview?.totalAccounts || 0}
                  </div>
                </div>
                <div className="bg-[#0b0b12] border border-[#222232] rounded-xl p-3">
                  <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Credits Used
                  </div>
                  <div className="text-lg font-bold text-zinc-100 mt-1 font-mono">
                    {overview?.totalSpentCredits || 0}
                  </div>
                </div>
                <div className="bg-[#0b0b12] border border-[#222232] rounded-xl p-3">
                  <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                    <InfinityIcon className="w-3.5 h-3.5 text-emerald-400" /> Your Admin Tier
                  </div>
                  <div className="text-sm font-semibold text-emerald-300 mt-1.5">
                    Unlimited Free
                  </div>
                </div>
              </div>

              {/* Pending Direct-Pay Top-Up Requests */}
              {pendingRequests.length > 0 && (
                <div className="bg-[#14120c] border border-amber-500/40 rounded-xl p-4 space-y-2.5">
                  <h3 className="text-xs font-semibold text-amber-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    Pending User Top-Up Requests ({pendingRequests.length})
                  </h3>
                  <div className="space-y-2">
                    {pendingRequests.map(reqItem => (
                      <div
                        key={reqItem.id}
                        className="bg-[#0a0a10] border border-[#262638] rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-zinc-100">
                            {reqItem.email || reqItem.accountId} · +{reqItem.credits} credits ($
                            {(reqItem.priceCents / 100).toFixed(2)})
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            {reqItem.paymentMethod}: <span className="text-amber-300">{reqItem.paymentReference}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => handleResolveTopUp(reqItem.id, false)}
                            disabled={busyAction === `resolve:${reqItem.id}`}
                            className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[11px] cursor-pointer"
                          >
                            Reject
                          </button>
                          <button
                            onClick={() => handleResolveTopUp(reqItem.id, true)}
                            disabled={busyAction === `resolve:${reqItem.id}`}
                            className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-[11px] cursor-pointer"
                          >
                            Approve &amp; Add Credits
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Direct Payment Handles (Works Without Stripe!) + Generate Voucher Codes */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-[#0b0b12] border border-[#232333] rounded-xl p-4 space-y-3">
                  <div>
                    <h3 className="text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
                      <CreditCard className="w-4 h-4 text-amber-400" />
                      Direct Payment Info (No Stripe Required)
                    </h3>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Enter where users should send payment to fund Ra development. You approve payments or send them a redeem code.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <label className="text-[10px] text-zinc-400 block mb-1">Cash App ($Cashtag)</label>
                      <input
                        type="text"
                        value={pmForm.cashAppTag || ''}
                        onChange={e => setPmForm(p => ({ ...p, cashAppTag: e.target.value }))}
                        placeholder="$YourCashTag"
                        className="w-full bg-[#13131e] border border-[#29293b] rounded-lg px-2.5 py-1.5 text-zinc-100 outline-none focus:border-amber-500/50"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-zinc-400 block mb-1">Venmo (@Handle)</label>
                      <input
                        type="text"
                        value={pmForm.venmoHandle || ''}
                        onChange={e => setPmForm(p => ({ ...p, venmoHandle: e.target.value }))}
                        placeholder="@YourVenmo"
                        className="w-full bg-[#13131e] border border-[#29293b] rounded-lg px-2.5 py-1.5 text-zinc-100 outline-none focus:border-amber-500/50"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-zinc-400 block mb-1">PayPal.me Link</label>
                      <input
                        type="text"
                        value={pmForm.paypalLink || ''}
                        onChange={e => setPmForm(p => ({ ...p, paypalLink: e.target.value }))}
                        placeholder="https://paypal.me/yourname"
                        className="w-full bg-[#13131e] border border-[#29293b] rounded-lg px-2.5 py-1.5 text-zinc-100 outline-none focus:border-amber-500/50"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-zinc-400 block mb-1">Zelle Email / Phone</label>
                      <input
                        type="text"
                        value={pmForm.zelleContact || ''}
                        onChange={e => setPmForm(p => ({ ...p, zelleContact: e.target.value }))}
                        placeholder="email or phone for Zelle"
                        className="w-full bg-[#13131e] border border-[#29293b] rounded-lg px-2.5 py-1.5 text-zinc-100 outline-none focus:border-amber-500/50"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <label className="text-[10px] text-zinc-400 block mb-1">Starter Credits (Signed In)</label>
                      <input
                        type="number"
                        min={0}
                        value={starterMemberInput}
                        onChange={e => setStarterMemberInput(e.target.value)}
                        className="w-full bg-[#13131e] border border-[#29293b] rounded-lg px-2.5 py-1.5 text-zinc-100 outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-zinc-400 block mb-1">Starter Credits (Guest)</label>
                      <input
                        type="number"
                        min={0}
                        value={starterGuestInput}
                        onChange={e => setStarterGuestInput(e.target.value)}
                        className="w-full bg-[#13131e] border border-[#29293b] rounded-lg px-2.5 py-1.5 text-zinc-100 outline-none"
                      />
                    </div>
                  </div>

                  <button
                    onClick={handleSaveAdminSettings}
                    disabled={busyAction === 'save_settings'}
                    className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs transition cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === 'save_settings' ? 'Saving...' : 'Save Payment Info & Pricing'}
                  </button>
                </div>

                {/* Right: Generate Redeemable Credit Codes + Direct Grant */}
                <div className="space-y-4">
                  <form
                    onSubmit={handleCreateRedeemCode}
                    className="bg-[#0b0b12] border border-[#232333] rounded-xl p-4 space-y-2.5"
                  >
                    <h3 className="text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
                      <Ticket className="w-4 h-4 text-emerald-400" />
                      Create Redeemable Credit Code
                    </h3>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <label className="text-[10px] text-zinc-400 block mb-1">Credits</label>
                        <input
                          type="number"
                          min={1}
                          value={newCodeCredits}
                          onChange={e => setNewCodeCredits(e.target.value)}
                          className="w-full bg-[#13131e] border border-[#29293b] rounded-lg px-2.5 py-1.5 text-zinc-100 outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-zinc-400 block mb-1">Sale $ (Log)</label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          value={newCodePriceUsd}
                          onChange={e => setNewCodePriceUsd(e.target.value)}
                          className="w-full bg-[#13131e] border border-[#29293b] rounded-lg px-2.5 py-1.5 text-zinc-100 outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-zinc-400 block mb-1">Label</label>
                        <input
                          type="text"
                          value={newCodeLabel}
                          onChange={e => setNewCodeLabel(e.target.value)}
                          className="w-full bg-[#13131e] border border-[#29293b] rounded-lg px-2.5 py-1.5 text-zinc-100 outline-none"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={busyAction === 'create_code'}
                      className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs transition cursor-pointer disabled:opacity-50"
                    >
                      Generate Top-Up Code
                    </button>

                    {(overview?.redeemCodes || []).length > 0 && (
                      <div className="max-h-28 overflow-y-auto space-y-1 pt-1">
                        {overview!.redeemCodes.slice(0, 6).map(c => (
                          <div
                            key={c.code}
                            className="flex items-center justify-between gap-2 text-[11px] bg-[#12121c] px-2.5 py-1.5 rounded-lg"
                          >
                            <span className="font-mono text-amber-300 truncate">{c.code}</span>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className={c.redeemedAt ? 'text-zinc-500' : 'text-emerald-300'}>
                                {c.redeemedAt ? 'Used' : `+${c.credits} cr`}
                              </span>
                              {!c.redeemedAt && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyCode(c.code)}
                                  className="text-zinc-400 hover:text-white cursor-pointer"
                                  title="Copy code"
                                >
                                  {copiedCode === c.code ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </form>

                  <form
                    onSubmit={handleGrantCredits}
                    className="bg-[#0b0b12] border border-[#232333] rounded-xl p-4 space-y-2.5"
                  >
                    <h3 className="text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
                      <Gift className="w-4 h-4 text-amber-400" />
                      Grant / Adjust Credits Directly by Email
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <input
                        type="text"
                        value={grantTarget}
                        onChange={e => setGrantTarget(e.target.value)}
                        placeholder="user@email.com or accountId"
                        className="sm:col-span-2 bg-[#13131e] border border-[#29293b] rounded-lg px-2.5 py-1.5 text-zinc-100 outline-none"
                      />
                      <input
                        type="number"
                        value={grantAmount}
                        onChange={e => setGrantAmount(e.target.value)}
                        placeholder="+250"
                        className="bg-[#13131e] border border-[#29293b] rounded-lg px-2.5 py-1.5 text-zinc-100 outline-none"
                      />
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={grantNote}
                        onChange={e => setGrantNote(e.target.value)}
                        placeholder="Optional note (e.g. Cash App verified)"
                        className="flex-1 bg-[#13131e] border border-[#29293b] rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                      />
                      <button
                        type="submit"
                        disabled={busyAction === 'grant' || !grantTarget.trim()}
                        className="px-3.5 py-1.5 rounded-lg bg-[#1d1d2d] hover:bg-[#27273c] border border-amber-500/40 text-amber-300 font-semibold text-xs cursor-pointer disabled:opacity-40"
                      >
                        Apply
                      </button>
                    </div>
                  </form>
                </div>
              </div>

              {/* Action Credit Costs Editor */}
              <div className="bg-[#0b0b12] border border-[#232333] rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-zinc-100">
                    Credits Charged Per Non-Admin Action
                  </h3>
                  <button
                    onClick={loadAdminOverview}
                    className="text-[11px] text-zinc-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${adminLoading ? 'animate-spin' : ''}`} /> Refresh
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  {(Object.keys(ACTION_LABELS) as CreditActionKey[]).map(key => (
                    <div key={key} className="bg-[#12121c] border border-[#242436] rounded-lg p-2">
                      <label className="text-[10px] text-zinc-400 block truncate mb-1" title={ACTION_LABELS[key]}>
                        {ACTION_LABELS[key]}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={costInputs[key] ?? 1}
                        onChange={e =>
                          setCostInputs(prev => ({
                            ...prev,
                            [key]: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full bg-[#090910] border border-[#2b2b3d] rounded px-2 py-1 text-amber-300 font-mono text-xs outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Accounts Table */}
              {overview && overview.accounts.length > 0 && (
                <div className="bg-[#0b0b12] border border-[#232333] rounded-xl p-4 space-y-2">
                  <h3 className="text-xs font-semibold text-zinc-100">Active Non-Admin Accounts</h3>
                  <div className="max-h-40 overflow-y-auto space-y-1.5 text-xs">
                    {overview.accounts.map(acc => (
                      <div
                        key={acc.accountId}
                        className="flex items-center justify-between gap-2 bg-[#12121c] rounded-lg px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-zinc-200 font-medium truncate">
                            {acc.email || acc.name || acc.accountId}
                          </div>
                          <div className="text-[10px] text-zinc-500 font-mono">
                            {acc.kind.toUpperCase()} · Spent {acc.totalSpentCredits} cr
                          </div>
                        </div>
                        <button
                          onClick={() => setGrantTarget(acc.email || acc.accountId)}
                          className="text-xs font-mono font-semibold text-amber-300 hover:underline shrink-0 cursor-pointer"
                        >
                          {acc.balance} cr
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* REGULAR USER WALLET / TOP-UP VIEW */}
          {(!isAdmin || activeTab === 'wallet') && (
            <div className="space-y-5">
              {/* Balance Hero */}
              <div className="bg-[#0b0b12] border border-amber-500/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
                    Available AI Credits
                  </div>
                  <div className="text-2xl font-bold text-amber-300 font-mono mt-0.5 flex items-center gap-2">
                    {wallet?.unlimited ? (
                      <>
                        <ShieldCheck className="w-6 h-6 text-emerald-400" />
                        <span className="text-emerald-300">Unlimited (Owner Admin)</span>
                      </>
                    ) : wallet && !wallet.billingEnabled ? (
                      <span className="text-emerald-300 text-lg">
                        Free Access Active ({wallet.balance ?? 0} Credits Saved)
                      </span>
                    ) : (
                      <span>{wallet?.balance ?? 0} Credits</span>
                    )}
                  </div>
                  {wallet && !wallet.unlimited && !wallet.billingEnabled && (
                    <p className="text-[11px] text-zinc-400 mt-1">
                      Credit charges are currently paused by the Owner — all features are open right now.
                    </p>
                  )}
                </div>

                {!wallet?.email && !isAdmin && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenSignIn();
                    }}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs cursor-pointer"
                  >
                    Sign In for 25 Starter Credits
                  </button>
                )}
              </div>

              {/* Redeem Code Box */}
              <form
                onSubmit={handleRedeemCode}
                className="bg-[#0b0b12] border border-[#232333] rounded-xl p-4 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200 shrink-0">
                  <Ticket className="w-4 h-4 text-emerald-400" />
                  <span>Redeem Credit Code</span>
                </div>
                <input
                  type="text"
                  value={redeemCodeInput}
                  onChange={e => setRedeemCodeInput(e.target.value)}
                  placeholder="Enter code (e.g. RA-500-ABCD-1234)"
                  className="flex-1 bg-[#13131f] border border-[#2b2b3f] rounded-xl px-3 py-2 text-xs text-zinc-100 font-mono uppercase outline-none focus:border-emerald-500/50"
                />
                <button
                  type="submit"
                  disabled={busyAction === 'redeem' || !redeemCodeInput.trim()}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs cursor-pointer disabled:opacity-40 shrink-0"
                >
                  {busyAction === 'redeem' ? 'Redeeming...' : 'Redeem Code'}
                </button>
              </form>

              {/* Credit Packs */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-zinc-200">Credit Packs</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {packs.map(pack => {
                    const isSelected = selectedPackId === pack.id;
                    return (
                      <div
                        key={pack.id}
                        onClick={() => setSelectedPackId(pack.id)}
                        className={`rounded-xl p-3.5 border transition cursor-pointer flex flex-col justify-between gap-3 ${
                          isSelected
                            ? 'bg-amber-500/10 border-amber-500/60'
                            : 'bg-[#0b0b12] border-[#232333] hover:border-[#373752]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-zinc-100">{pack.name}</span>
                            {pack.popular && (
                              <span className="text-[10px] font-semibold text-amber-300">Popular</span>
                            )}
                          </div>
                          <div className="text-lg font-bold text-amber-300 font-mono mt-1">
                            {pack.credits} Credits
                          </div>
                          <div className="text-xs text-zinc-300 font-semibold">
                            ${(pack.priceCents / 100).toFixed(2)}
                          </div>
                          <p className="text-[11px] text-zinc-400 mt-1">{pack.description}</p>
                        </div>

                        {wallet?.stripeConfigured ? (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              handleStripeCheckout(pack.id);
                            }}
                            disabled={busyAction === `stripe:${pack.id}`}
                            className="w-full py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-[11px] cursor-pointer"
                          >
                            {busyAction === `stripe:${pack.id}` ? 'Opening Checkout...' : 'Buy with Card'}
                          </button>
                        ) : (
                          <div className="text-[11px] text-amber-300 font-medium">
                            {isSelected ? 'Selected below ↓' : 'Select pack'}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Direct Payment Request Form (No Stripe Needed!) */}
              <form
                onSubmit={handleSubmitTopUpRequest}
                className="bg-[#0b0b12] border border-[#242435] rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
                    <PlusCircle className="w-4 h-4 text-amber-400" />
                    Request Direct Credit Top-Up
                  </h3>
                  <span className="text-[11px] text-zinc-400">
                    Pack: {packs.find(p => p.id === selectedPackId)?.name || selectedPackId}
                  </span>
                </div>

                {hasDirectHandles ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    {pm.cashAppTag && (
                      <div className="bg-[#13131f] border border-[#28283a] rounded-lg px-2.5 py-2">
                        <div className="text-zinc-400">Cash App</div>
                        <div className="font-mono font-semibold text-emerald-300 truncate">{pm.cashAppTag}</div>
                      </div>
                    )}
                    {pm.venmoHandle && (
                      <div className="bg-[#13131f] border border-[#28283a] rounded-lg px-2.5 py-2">
                        <div className="text-zinc-400">Venmo</div>
                        <div className="font-mono font-semibold text-cyan-300 truncate">{pm.venmoHandle}</div>
                      </div>
                    )}
                    {pm.paypalLink && (
                      <div className="bg-[#13131f] border border-[#28283a] rounded-lg px-2.5 py-2">
                        <div className="text-zinc-400">PayPal</div>
                        <div className="font-mono font-semibold text-blue-300 truncate">{pm.paypalLink}</div>
                      </div>
                    )}
                    {pm.zelleContact && (
                      <div className="bg-[#13131f] border border-[#28283a] rounded-lg px-2.5 py-2">
                        <div className="text-zinc-400">Zelle</div>
                        <div className="font-mono font-semibold text-purple-300 truncate">{pm.zelleContact}</div>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-zinc-400">
                    {pm.instructions ||
                      'Send payment directly to the Owner Admin or enter a confirmation reference below so the Owner can approve your credits.'}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <select
                    value={paymentMethod}
                    onChange={e => setPaymentMethod(e.target.value)}
                    className="bg-[#13131f] border border-[#2a2a3e] rounded-xl px-3 py-2 text-zinc-100 outline-none"
                  >
                    <option value="Cash App">Cash App</option>
                    <option value="Venmo">Venmo</option>
                    <option value="PayPal">PayPal</option>
                    <option value="Zelle">Zelle</option>
                    <option value="Direct Transfer">Other Direct Payment</option>
                  </select>
                  <input
                    type="text"
                    value={paymentRef}
                    onChange={e => setPaymentRef(e.target.value)}
                    placeholder="Your payment handle / confirmation note"
                    className="sm:col-span-2 bg-[#13131f] border border-[#2a2a3e] rounded-xl px-3 py-2 text-zinc-100 outline-none focus:border-amber-500/50"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyAction === 'topup' || !paymentRef.trim()}
                  className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs transition cursor-pointer disabled:opacity-40"
                >
                  {busyAction === 'topup' ? 'Submitting...' : 'Submit Top-Up Request for Owner Approval'}
                </button>
              </form>

              {/* Cost Table */}
              {wallet?.actionCosts && (
                <div className="bg-[#0b0b12] border border-[#232333] rounded-xl p-4 space-y-2">
                  <h3 className="text-xs font-semibold text-zinc-200">Credit Pricing Per Action</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {(Object.keys(ACTION_LABELS) as CreditActionKey[]).map(key => (
                      <div
                        key={key}
                        className="flex items-center justify-between bg-[#12121c] rounded-lg px-3 py-2"
                      >
                        <span className="text-zinc-300">{ACTION_LABELS[key]}</span>
                        <span className="font-mono text-amber-300 font-semibold">
                          {wallet.actionCosts[key] ?? 1} cr
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recent Activity */}
              {wallet && wallet.recentTransactions.length > 0 && (
                <div className="bg-[#0b0b12] border border-[#232333] rounded-xl p-4 space-y-2">
                  <h3 className="text-xs font-semibold text-zinc-200">Recent Credit Activity</h3>
                  <div className="max-h-40 overflow-y-auto space-y-1.5 text-xs">
                    {wallet.recentTransactions.map(tx => (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between gap-2 bg-[#12121c] rounded-lg px-3 py-1.5"
                      >
                        <div className="truncate text-zinc-300">{tx.description}</div>
                        <span
                          className={`font-mono font-semibold shrink-0 ${
                            tx.creditsDelta >= 0 ? 'text-emerald-300' : 'text-zinc-400'
                          }`}
                        >
                          {tx.creditsDelta >= 0 ? `+${tx.creditsDelta}` : tx.creditsDelta} cr
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

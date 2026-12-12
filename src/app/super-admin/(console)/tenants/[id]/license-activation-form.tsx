"use client";

import { useState } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { Field } from "@/components/ui/layout";
import { activateLicenseAction } from "@/app/super-admin/admin-actions";

interface PlanOption {
  id: string;
  name: string;
  price_idr: number;
  duration_days: number;
}

interface PromotionOption {
  id: string;
  code: string;
  name: string;
  bonus_days: number;
}

export function LicenseActivationForm({
  tenantId,
  plans,
  today,
  bonusEnabled,
  bonusDays,
  bonusUsed,
  promotions,
}: {
  tenantId: string;
  plans: PlanOption[];
  today: string;
  bonusEnabled: boolean;
  bonusDays: number;
  bonusUsed: boolean;
  promotions: PromotionOption[];
}) {
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const [months, setMonths] = useState(12);
  const [amount, setAmount] = useState(plans[0]?.price_idr ?? 0);
  const [promotionId, setPromotionId] = useState("");
  const [applyBonus, setApplyBonus] = useState(bonusEnabled && !bonusUsed);
  const selected = plans.find((plan) => plan.id === planId) ?? null;
  const selectedPromotion = promotions.find((promotion) => promotion.id === promotionId) ?? null;
  const bonus = bonusUsed
    ? 0
    : selectedPromotion?.bonus_days ?? (applyBonus && bonusEnabled ? bonusDays : 0);

  function onPlanChange(nextId: string) {
    setPlanId(nextId);
    const nextPlan = plans.find((plan) => plan.id === nextId);
    if (nextPlan) setAmount(nextPlan.price_idr * months);
  }

  function onMonthsChange(nextMonths: number) {
    setMonths(nextMonths);
    if (selected) setAmount(selected.price_idr * nextMonths);
  }

  if (plans.length === 0) {
    return <p className="text-xs text-muted">Belum ada paket aktif. Buat paket terlebih dahulu di halaman Paket.</p>;
  }

  return (
    <form action={activateLicenseAction} className="space-y-3">
      <input type="hidden" name="tenantId" value={tenantId} />
      <input type="hidden" name="returnTo" value={`/super-admin/tenants/${tenantId}`} />
      <Field label="Paket" htmlFor="planId">
        <select id="planId" name="planId" value={planId} onChange={(event) => onPlanChange(event.target.value)} className="input-base">
          {plans.map((plan) => (
            <option key={plan.id} value={plan.id}>{plan.name} · {plan.duration_days} hari</option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Mulai" htmlFor="startDate">
          <input id="startDate" name="startDate" type="date" required defaultValue={today} className="input-base" />
        </Field>
        <Field label="Durasi (bulan)" htmlFor="months">
          <input
            id="months"
            name="months"
            type="number"
            min={1}
            max={120}
            required
            value={months}
            onChange={(event) => onMonthsChange(Number(event.target.value) || 1)}
            className="input-base"
          />
        </Field>
      </div>
      <Field label="Nominal dibayar (Rp)" htmlFor="amountIdr" help="Isi 0 untuk kompensasi tanpa pembayaran; tidak dicatat sebagai pemasukan platform.">
        <input
          id="amountIdr"
          name="amountIdr"
          type="number"
          min={0}
          step={1}
          required
          value={amount}
          onChange={(event) => setAmount(Number(event.target.value) || 0)}
          className="input-base"
        />
      </Field>
      <Field label="Referensi pembayaran" htmlFor="paymentReference">
        <input id="paymentReference" name="paymentReference" maxLength={120} placeholder="No. transfer / catatan WhatsApp" className="input-base" />
      </Field>
      <Field label="Catatan aktivasi" htmlFor="note">
        <input id="note" name="note" maxLength={300} className="input-base" />
      </Field>
      <input type="hidden" name="promotionId" value={promotionId} />
      {promotions.length > 0 ? (
        <Field
          label="Promosi"
          htmlFor="promotionId"
          help="Promosi terpilih menggantikan bonus platform."
        >
          <select
            id="promotionId"
            value={promotionId}
            onChange={(event) => {
              setPromotionId(event.target.value);
              setApplyBonus(!event.target.value && bonusEnabled && !bonusUsed);
            }}
            disabled={bonusUsed}
            className="input-base"
          >
            <option value="">Tanpa kode promosi</option>
            {promotions.map((promotion) => (
              <option key={promotion.id} value={promotion.id}>
                {promotion.code} · {promotion.name} (+{promotion.bonus_days} hari)
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      <label className="flex items-start gap-2 text-xs text-ink">
        <input
          type="checkbox"
          name="applyBonus"
          checked={!selectedPromotion && applyBonus}
          onChange={(event) => setApplyBonus(event.target.checked)}
          disabled={bonusUsed || Boolean(selectedPromotion) || !bonusEnabled}
          className="mt-0.5 h-3.5 w-3.5"
        />
        <span>
          {bonusUsed
            ? "Bonus pembelian sudah pernah diberikan untuk tenant ini."
            : selectedPromotion
              ? `Promosi ${selectedPromotion.code} memberi ${selectedPromotion.bonus_days} hari bonus.`
              : `Terapkan bonus platform ${bonusEnabled ? `${bonusDays} hari` : "(nonaktif)"} setelah masa berbayar.`}
        </span>
      </label>
      <p className="text-2xs leading-5 text-muted">
        Masa aktif = tanggal mulai + durasi bulan + {bonus} hari bonus. Bonus hanya dapat diberikan sekali per tenant.
        Konfirmasi pembayaran harus sudah dilakukan di luar sistem.
      </p>
      <SubmitButton className="w-full" pendingLabel="Mengaktifkan…">Aktifkan lisensi</SubmitButton>
    </form>
  );
}

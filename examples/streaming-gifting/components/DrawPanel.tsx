'use client';

import { useEffect, useState } from 'react';
import { Alert, Button, Tag, type TagProps } from '@fourthwall-examples/ui';
import { Section } from '@/components/Section';
import type { Draw } from '@/lib/draw';
import type { EmbeddedAuth } from '@/lib/embeddedSettings';

const STATUS_LABEL: Record<Draw['status'], string> = {
  idle: 'Waiting',
  open: 'Open',
  sending: 'Sending winners',
  failed: 'Not finished',
  ended: 'Ended without winners',
  finished: 'Finished',
};

const STATUS_APPEARANCE: Record<Draw['status'], TagProps['appearance']> = {
  idle: 'neutral',
  open: 'success',
  sending: 'neutral',
  failed: 'critical',
  ended: 'alert',
  finished: 'brand',
};

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-3xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

/**
 * Live draw state — status, entrant count, countdown, and the chat announcement.
 * Draws open automatically (the GIFT_DRAW_STARTED webhook); "Draw now" just closes
 * the window early, and "Send again" retries a failed finish (POST `/api/draw/finish`).
 */
export function DrawPanel({ auth, draw }: { auth: EmbeddedAuth; draw: Draw }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Tick once a second while the window is counting down.
  useEffect(() => {
    if (draw.status !== 'open' || !draw.endsAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [draw.status, draw.endsAt]);

  const secondsLeft =
    draw.status === 'open' && draw.endsAt ? Math.max(0, Math.ceil((draw.endsAt - now) / 1000)) : null;

  async function drawNow() {
    setBusy(true);
    setError(null);
    try {
      const signed = new URLSearchParams({
        shop_id: auth.shopId,
        hmac: auth.hmac,
        timestamp: auth.timestamp,
      }).toString();
      const res = await fetch(`/api/draw/finish?${signed}`, {
        method: 'POST',
        body: JSON.stringify({ drawId: draw.id }),
      });
      if (!res.ok) {
        throw new Error(((await res.json()) as { error?: string }).error ?? 'Failed to draw');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to draw');
    } finally {
      setBusy(false);
    }
  }

  const description =
    draw.status === 'idle'
      ? 'Waiting for a gift purchase — each one opens a draw.'
      : draw.quantity > 1
        ? `${draw.offerName} · ${draw.quantity} winners`
        : draw.offerName;

  return (
    <Section
      title="Current draw"
      description={description}
      aside={<Tag appearance={STATUS_APPEARANCE[draw.status]}>{STATUS_LABEL[draw.status]}</Tag>}
      footer={
        draw.status === 'open' || draw.status === 'failed' ? (
          <Button appearance="primary" loading={busy} onClick={drawNow}>
            {draw.status === 'open' ? 'Draw now' : 'Send again'}
          </Button>
        ) : null
      }
    >
      <div className="space-y-4">
        {(error || draw.status === 'failed') && (
          <Alert appearance="critical" title="Couldn’t finish the draw">
            {error} {draw.status === 'failed' && '“Send again” sends the same winners.'}
          </Alert>
        )}
        {draw.status === 'ended' && (
          <Alert appearance="alert" title="The draw already ended">
            Fourthwall didn’t get the winners in time, so nobody won. You can redo the draw.
          </Alert>
        )}
        {draw.announcement && draw.status === 'open' && (
          <p className="rounded-control border border-border bg-muted px-4 py-2.5 text-sm">
            {draw.announcement}
          </p>
        )}
        <div className="flex items-center gap-10">
          <Stat label="Entrants" value={String(draw.entrants.length)} />
          {secondsLeft !== null && <Stat label="Closes in" value={`${secondsLeft}s`} />}
        </div>
      </div>
    </Section>
  );
}

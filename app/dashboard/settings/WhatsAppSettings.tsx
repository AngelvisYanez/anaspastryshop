'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';

type BridgeResponse = { state?: string; instance?: { state?: string; phone?: string | null }; qr?: string | null; pairingCode?: string | null; error?: string };

const PAIRING_REFRESH_MS = 5000;
const PAIRING_POLL_WINDOW_MS = 5 * 60_000;

export default function WhatsAppSettings() {
  const [state, setState] = useState('loading');
  const [qr, setQr] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [linkedPhone, setLinkedPhone] = useState<string | null>(null);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [pairingAttempt, setPairingAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const requestGeneration = useRef(0);
  const switching = useRef(false);

  const refresh = useCallback(async (connect = false) => {
    if (inFlight.current || switching.current) return;
    inFlight.current = true;
    const generation = requestGeneration.current;
    try {
      const response = await fetch(`/api/dashboard/whatsapp${connect ? '?connect=1' : ''}`, { cache: 'no-store' });
      const data: BridgeResponse = await response.json();
      if (generation !== requestGeneration.current) return;
      if (!response.ok) throw new Error(data.error || 'Error de conexión');
      const next = data.instance?.state || data.state || 'close';
      setState(next);
      if (connect) setPairingAttempt((attempt) => attempt + 1);
      setLinkedPhone(next === 'close' ? null : data.instance?.phone || null);
      if (next === 'open') { setQr(null); setPairingCode(null); }
      else if (data.qr) setQr(data.qr);
      else if (next === 'close' && !connect) setQr(null);
      if (next !== 'open') setPairingCode(data.pairingCode || null);
      setError(null);
    } catch (cause) {
      if (generation === requestGeneration.current) {
        setError(cause instanceof Error ? cause.message : 'Error de conexión');
      }
    } finally {
      if (generation === requestGeneration.current) inFlight.current = false;
    }
  }, []);

  const pairing = state === 'connecting' || state === 'pairing' || Boolean(pairingCode);

  useEffect(() => {
    function refreshWhenVisible() {
      if (document.visibilityState === 'visible') void refresh();
    }
    refreshWhenVisible();
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [refresh]);

  useEffect(() => {
    if (!pairing) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, PAIRING_REFRESH_MS);
    const deadline = window.setTimeout(() => window.clearInterval(interval), PAIRING_POLL_WINDOW_MS);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(deadline);
    };
  }, [pairing, pairingAttempt, refresh]);

  async function disconnect(reconnect = false) {
    requestGeneration.current++;
    inFlight.current = false;
    switching.current = true;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/dashboard/whatsapp', { method: 'DELETE' });
      const data: BridgeResponse = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo desvincular');
      setState('close');
      setLinkedPhone(null);
      setQr(null);
      setPairingCode(null);
      switching.current = false;
      if (reconnect) await refresh(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Error de conexión');
    } finally { switching.current = false; setBusy(false); }
  }

  async function generatePairingCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    requestGeneration.current++;
    inFlight.current = false;
    switching.current = true;
    setBusy(true);
    setError(null);
    setPairingCode(null);
    try {
      const response = await fetch('/api/dashboard/whatsapp', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone.trim() }),
      });
      const data: BridgeResponse = await response.json();
      if (!response.ok || !data.pairingCode) throw new Error(data.error || 'No se pudo generar el código');
      setPairingCode(data.pairingCode);
      setState(data.state || 'connecting');
      setPairingAttempt((attempt) => attempt + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo generar el código');
    } finally { switching.current = false; setBusy(false); }
  }

  const connected = state === 'open';
  const linked = connected || Boolean(linkedPhone && (state === 'pairing' || state === 'reconnecting'));
  const label = connected ? 'Conectado' : state === 'reconnecting' ? 'Número vinculado; reconectando' : state === 'pairing' ? 'Finalizando vinculación' : state === 'connecting' ? 'Esperando vinculación' : state === 'loading' ? 'Cargando...' : 'Desconectado';

  return <section className="min-w-0 rounded-2xl border border-card-border bg-card p-4 shadow-sm sm:p-6 lg:p-7">
    <h2 className="text-lg font-bold text-foreground sm:text-xl">WhatsApp de notificaciones</h2>
    <p className="mt-2 text-sm text-muted">Vincula el número que enviará los avisos de pagos y las novedades autorizadas.</p>
    <p className="mt-4 text-sm text-foreground" aria-live="polite">Estado: <strong>{label}</strong></p>
    {linkedPhone && <p className="mt-2 text-sm text-foreground">Número vinculado: <strong dir="ltr">+{linkedPhone}</strong></p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
    {qr && !linked && <div className="mt-4 max-w-[280px]">
      <Image src={qr} alt="Código QR para vincular WhatsApp" width={280} height={280} unoptimized className="h-auto w-full rounded-xl bg-white p-2" />
      <p className="mt-2 text-sm text-muted">En WhatsApp: Dispositivos vinculados → Vincular dispositivo.</p>
    </div>}
    {!linked && <form onSubmit={generatePairingCode} className="mt-5 max-w-md rounded-xl border border-card-border p-4">
      <h3 className="font-bold text-foreground">Vincular con código</h3>
      <p className="mt-1 text-sm text-muted">Si el QR cambia antes de escanearlo, usa el número de WhatsApp que quieres vincular.</p>
      <label htmlFor="bridge-phone" className="mt-4 block text-sm font-medium text-foreground">Número con código de país</label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input id="bridge-phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="+58 412 1234567" value={phone} onChange={(event) => setPhone(event.target.value)} className="min-h-11 min-w-0 flex-1 rounded-lg border border-card-border bg-background px-3 text-foreground" />
        <button type="submit" disabled={busy} className="min-h-11 rounded-lg border border-card-border px-4 py-2 text-sm font-bold text-foreground disabled:opacity-50">{busy ? 'Generando...' : pairingCode ? 'Generar otro código' : 'Generar código'}</button>
      </div>
      {pairingCode && <div className="mt-4 rounded-lg bg-background p-4" aria-live="polite">
        <p className="text-sm text-muted">Introduce este código en tu teléfono:</p>
        <p className="mt-2 font-mono text-2xl font-bold tracking-[0.2em] text-foreground select-all">{pairingCode.replace(/(.{4})/g, '$1 ').trim()}</p>
        <p className="mt-3 text-sm text-muted">WhatsApp → Dispositivos vinculados → Vincular dispositivo → Vincular con número de teléfono. Si caduca, genera otro código.</p>
      </div>}
    </form>}
    <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      {!linked && <button type="button" disabled={busy} onClick={() => { if (qr) void disconnect(true); else void refresh(true); }} className="min-h-11 rounded-lg bg-accent-solid px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{qr ? 'Generar otro QR' : 'Generar QR'}</button>}
      {linked && <>
        <button type="button" disabled={busy} onClick={() => void disconnect(false)} className="min-h-11 rounded-lg border border-card-border px-4 py-2 text-sm font-bold text-foreground disabled:opacity-50">Desvincular</button>
        <button type="button" disabled={busy} onClick={() => void disconnect(true)} className="min-h-11 rounded-lg bg-accent-solid px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Vincular otro número</button>
      </>}
    </div>
  </section>;
}

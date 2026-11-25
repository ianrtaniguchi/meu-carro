import React, { useState } from 'react';
import { Cloud, CloudUpload, GitMerge, HardDrive } from 'lucide-react';
import { MigrationScenario } from '../../storage/migrationService';

interface MigrationModalProps {
  scenario: MigrationScenario;
  onSendOrMergeLocalToCloud: () => Promise<void>;
  onKeepCloudOnly: () => void;
}

export const MigrationModal: React.FC<MigrationModalProps> = ({
  scenario,
  onSendOrMergeLocalToCloud,
  onKeepCloudOnly,
}) => {
  const [busy, setBusy] = useState(false);

  if (scenario.type === 'none') return null;

  const handleMerge = async () => {
    setBusy(true);
    try {
      await onSendOrMergeLocalToCloud();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-gh-border bg-gh-surface p-5 space-y-4 shadow-2xl">
        {scenario.type === 'cloud_empty_has_local' ? (
          <>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gh-blue/15 text-gh-blue">
                <CloudUpload className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-gh-text">
                  Enviar dados locais para a nuvem?
                </h2>
                <p className="text-xs text-gh-muted">
                  Sua nuvem no Firestore está vazia, mas encontramos dados salvos neste aparelho.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-gh-border bg-gh-bg p-3.5 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-gh-text">
                <HardDrive className="h-3.5 w-3.5 text-gh-green" />
                Dados locais encontrados (`meucarro_db_v1`):
              </div>
              <p className="text-gh-muted">
                • <strong>{scenario.localSummary.cars}</strong> carro(s),{' '}
                <strong>{scenario.localSummary.fuels}</strong> abastecimento(s) e{' '}
                <strong>{scenario.localSummary.maintenances}</strong> manutenção(ões).
              </p>
              <p className="text-[11px] text-gh-muted pt-1">
                Seus dados locais não serão apagados do aparelho.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleMerge}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gh-greenBtn py-3.5 px-4 text-sm font-bold text-white active:scale-95 disabled:opacity-50 transition"
              >
                <CloudUpload className="h-4 w-4" />
                {busy ? 'Enviando para o Firestore...' : 'Enviar tudo para a Nuvem'}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={onKeepCloudOnly}
                className="w-full rounded-xl border border-gh-border bg-gh-elevated py-2.5 px-4 text-xs font-medium text-gh-muted hover:text-gh-text"
              >
                Agora não (começar nuvem do zero)
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gh-yellow/15 text-gh-yellow">
                <GitMerge className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-gh-text">
                  Dados encontrados na Nuvem e no Aparelho
                </h2>
                <p className="text-xs text-gh-muted">
                  Como você prefere sincronizar seus registros?
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-gh-border bg-gh-bg p-3 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-gh-text">
                  <HardDrive className="h-3.5 w-3.5 text-gh-green" />
                  Neste aparelho
                </div>
                <p className="text-gh-muted">
                  {scenario.localSummary.cars} carro(s)
                  <br />
                  {scenario.localSummary.fuels} abast.
                  <br />
                  {scenario.localSummary.maintenances} manut.
                </p>
              </div>

              <div className="rounded-xl border border-gh-border bg-gh-bg p-3 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-gh-text">
                  <Cloud className="h-3.5 w-3.5 text-gh-blue" />
                  Na Nuvem
                </div>
                <p className="text-gh-muted">
                  {scenario.cloudSummary.cars} carro(s)
                  <br />
                  {scenario.cloudSummary.fuels} abast.
                  <br />
                  {scenario.cloudSummary.maintenances} manut.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleMerge}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gh-blueBtn py-3.5 px-4 text-sm font-bold text-white active:scale-95 disabled:opacity-50 transition"
              >
                <GitMerge className="h-4 w-4" />
                {busy
                  ? 'Mesclando registros...'
                  : 'Mesclar dados locais com a Nuvem (sem duplicar)'}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={onKeepCloudOnly}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-gh-border bg-gh-elevated py-3 px-4 text-xs font-semibold text-gh-text hover:border-gh-blue"
              >
                <Cloud className="h-4 w-4 text-gh-blue" />
                Manter apenas os dados que já estão na Nuvem
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

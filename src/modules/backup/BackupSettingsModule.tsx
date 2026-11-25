import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Database,
  Download,
  FileJson,
  HardDrive,
  LogIn,
  LogOut,
  ShieldCheck,
  Upload,
  User as UserIcon,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ImportMode } from '../../storage/storageService';
import { CURRENT_SCHEMA_VERSION, STORAGE_PREFIX } from '../../types';
import { formatDateBR, getTodayISO } from '../../utils/format';
import { CarsModule } from '../cars/CarsModule';
import { SyncStatusBadge } from '../auth/SyncStatusBadge';

export const BackupSettingsModule: React.FC = () => {
  const {
    firebaseEnabled,
    user,
    setLocalOnlyBypass,
    logout,
    syncState,
    settings,
    cars,
    allFuelEntries,
    allMaintenanceEntries,
    exportBackupJSON,
    importBackupJSON,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>('merge');
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleExport = async () => {
    try {
      setStatusMessage(null);
      const data = await exportBackupJSON();
      const jsonString = JSON.stringify(data, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `meucarro_backup_${getTodayISO()}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setStatusMessage({
        type: 'success',
        text: 'Backup JSON exportado com sucesso! Guarde o arquivo no iCloud Drive ou Arquivos do iPhone.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Erro ao exportar arquivo de backup.',
      });
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMessage(null);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const summary = await importBackupJSON(parsed, importMode);
      setStatusMessage({
        type: 'success',
        text: `Backup importado (${
          importMode === 'merge' ? 'mesclado' : 'substituído'
        }): ${summary.carsCount} carro(s), ${summary.fuelCount} abastecimento(s) e ${summary.maintenanceCount} manutenção(ões).`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'O arquivo selecionado não é um backup JSON válido do Meu Carro.',
      });
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Gestão de Carros */}
      <CarsModule />

      <hr className="border-gh-border" />

      {/* Conta e Sincronização Firebase */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-gh-text">
              Sincronização na Nuvem
            </h2>
            <p className="text-xs text-gh-muted">
              Firebase Auth + Firestore com cache offline persistente
            </p>
          </div>
          <SyncStatusBadge syncState={syncState} />
        </div>

        <div className="rounded-xl border border-gh-border bg-gh-surface p-4 space-y-3">
          {!firebaseEnabled ? (
            <div className="text-xs text-gh-muted space-y-1">
              <p className="font-semibold text-gh-text">
                Modo Local (IndexedDB)
              </p>
              <p>
                Variáveis <code className="text-gh-blue">VITE_FIREBASE_*</code> não detectadas no ambiente. O app está operando 100% no IndexedDB local.
              </p>
            </div>
          ) : user ? (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gh-blue/15 text-gh-blue">
                  <UserIcon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-gh-text truncate">
                    {user.email ?? user.displayName ?? 'Conta Conectada'}
                  </p>
                  <p className="text-[11px] text-gh-muted truncate">
                    Caminho: <code>users/{user.uid.slice(0, 6)}.../carro/app/</code>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={logout}
                className="flex shrink-0 items-center gap-1.5 rounded-xl border border-gh-border bg-gh-elevated px-3 py-2 text-xs font-semibold text-gh-text hover:border-gh-red hover:text-gh-red transition"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sair
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs text-gh-muted">
                Você está usando apenas o armazenamento local neste momento.
              </div>
              <button
                type="button"
                onClick={() => setLocalOnlyBypass(false)}
                className="flex shrink-0 items-center gap-1.5 rounded-xl bg-gh-blueBtn px-3.5 py-2 text-xs font-semibold text-white"
              >
                <LogIn className="h-3.5 w-3.5" />
                Fazer Login
              </button>
            </div>
          )}
        </div>
      </div>

      <hr className="border-gh-border" />

      {/* Seção de Backup e Segurança dos Dados */}
      <div className="space-y-3.5">
        <div>
          <h2 className="text-lg font-bold text-gh-text">
            Backup em JSON ({user ? 'Nuvem + Local' : 'Local'})
          </h2>
          <p className="text-xs text-gh-muted">
            Exporte ou importe uma cópia completa dos seus dados em JSON a qualquer momento.
          </p>
        </div>

        {statusMessage && (
          <div
            className={`rounded-xl border p-3.5 text-xs font-medium ${
              statusMessage.type === 'success'
                ? 'border-gh-green/50 bg-gh-green/10 text-gh-green'
                : 'border-gh-red/50 bg-gh-red/10 text-gh-red'
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        <div className="rounded-xl border border-gh-border bg-gh-surface p-4 space-y-4">
          <div className="flex items-center justify-between text-xs">
            <span className="text-gh-muted">Último backup exportado:</span>
            <span className="font-semibold text-gh-text">
              {settings.lastBackupAt
                ? formatDateBR(settings.lastBackupAt)
                : 'Nunca realizado'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleExport}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gh-greenBtn py-3.5 px-4 text-sm font-bold text-white shadow-sm active:scale-95 transition"
          >
            <Download className="h-4 w-4" />
            Exportar Backup (.JSON)
          </button>

          <div className="border-t border-gh-border pt-3.5 space-y-3">
            <p className="text-xs font-semibold text-gh-text">
              Importar Backup (.JSON)
            </p>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setImportMode('merge')}
                className={`rounded-lg border p-2.5 text-left transition ${
                  importMode === 'merge'
                    ? 'border-gh-blue bg-gh-blue/15 text-gh-text'
                    : 'border-gh-border bg-gh-bg text-gh-muted'
                }`}
              >
                <div className="font-bold">Mesclar dados</div>
                <div className="text-[10px] opacity-80">
                  Mantém os atuais e adiciona/atualiza os do arquivo
                </div>
              </button>

              <button
                type="button"
                onClick={() => setImportMode('replace')}
                className={`rounded-lg border p-2.5 text-left transition ${
                  importMode === 'replace'
                    ? 'border-gh-red bg-gh-red/15 text-gh-text'
                    : 'border-gh-border bg-gh-bg text-gh-muted'
                }`}
              >
                <div className="font-bold">Substituir tudo</div>
                <div className="text-[10px] opacity-80">
                  Apaga os dados atuais e restaura apenas o arquivo
                </div>
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-gh-border bg-gh-elevated py-3 px-4 text-sm font-semibold text-gh-text hover:border-gh-blue active:scale-95 transition"
            >
              <Upload className="h-4 w-4 text-gh-blue" />
              Selecionar Arquivo de Backup JSON
            </button>
          </div>
        </div>

        {/* Diagnóstico Técnico do Storage */}
        <div className="rounded-xl border border-gh-border bg-gh-surface/60 p-4 space-y-2 text-xs text-gh-muted">
          <div className="flex items-center gap-2 font-semibold text-gh-text">
            <Database className="h-4 w-4 text-gh-blue" />
            Informações Técnicas de Armazenamento
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="flex items-center gap-1.5">
              <HardDrive className="h-3.5 w-3.5 text-gh-muted" />
              <span>Prefixo local:</span>
              <code className="text-gh-blue">{STORAGE_PREFIX}</code>
            </div>
            <div className="flex items-center gap-1.5">
              <FileJson className="h-3.5 w-3.5 text-gh-muted" />
              <span>Schema:</span>
              <code className="text-gh-blue">v{CURRENT_SCHEMA_VERSION}</code>
            </div>
            <div className="flex items-center gap-1.5 col-span-2">
              <Cloud className="h-3.5 w-3.5 text-gh-blue" />
              <span>Adapter ativo:</span>
              <span className="text-gh-text font-medium">
                {user
                  ? 'FirestoreAdapter (cache offline multi-tab)'
                  : 'IndexedDBStorageAdapter (meucarro_db_v1)'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 col-span-2">
              <ShieldCheck className="h-3.5 w-3.5 text-gh-green" />
              <span>Storage Persistente:</span>
              <span className="text-gh-text font-medium">
                {settings.storagePersisted
                  ? 'Ativo (protegido pelo navegador)'
                  : 'Padrão IndexedDB + espelho LocalStorage'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 col-span-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-gh-green" />
              <span>
                Registros totais: {cars.length} carro(s), {allFuelEntries.length}{' '}
                abastecimento(s), {allMaintenanceEntries.length} manutenção(ões)
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

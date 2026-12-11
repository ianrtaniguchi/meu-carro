# Meu Carro 🚗

PWA pessoal para controle de abastecimentos, cálculo de consumo (`km/l` e `R$/km`), histórico de manutenções e alertas de vencimento por quilometragem e prazo. Projetado sob medida para uso no **iPhone** (instalado na Tela de Início via Safari) com funcionamento **100% offline**, sincronização na nuvem via **Firebase (Auth + Firestore)** e visual escuro estilo GitHub.

## ✨ Funcionalidades

- **Multi-carros**: Cadastre um ou mais veículos (apelido, marca/modelo, ano, placa opcional e odômetro atual) e alterne rapidamente no topo.
- **Abastecimentos**: Data, odômetro, litros, valor total, cálculo automático do preço por litro (`R$/L`), tipo de combustível, posto e marcação de **Tanque Cheio**.
- **Consumo Inteligente**: Calcula `km/l` exato entre abastecimentos de tanque cheio (acumulando abastecimentos parciais intermediários), média geral, média recente e custo por km rodado.
- **Manutenções e Lembretes**: Troca de óleo, filtros, pneus, freios, revisão, bateria, alinhamento/balanceamento ou serviço personalizado, com configuração de lembrete para **"Próxima em X km e/ou Y meses"**.
- **Dashboard e Gráficos Leves**: Gasto do mês, gasto total, alertas de manutenção vencida/próxima, atalhos rápidos (`+ Abastecimento` e `+ Manutenção`) e gráficos nativos em SVG sem bibliotecas pesadas.
- **Sincronização em Nuvem (Firebase Auth + Firestore) & Offline-First**:
  - Usa o mesmo projeto Firebase (`meu-treino-2007`) com variáveis `VITE_FIREBASE_*`.
  - Login restrito a contas já existentes (E-mail/Senha ou Google, sem tela de criar conta) e sessão persistente no iPhone.
  - Estrutura no Firestore com número ímpar de segmentos para coleções e par para documentos:
    `users/{uid}/carro/app/{cars|fuelings|maintenances|settings}/{docId}`, onde `carro` é uma coleção e `app` é um documento fixo dentro dela.
  - Cache local persistente do Firestore (`persistentLocalCache` com `persistentMultipleTabManager`) para funcionar offline e sincronizar ao reconectar.
  - Indicador discreto de status no topo (`Sincronizado`, `Sincronizando`, `Offline/Pendente`, `Local`).
  - Migração inteligente no primeiro login a partir do banco local IndexedDB (`meucarro_db_v1`) sem apagar os dados locais e sem duplicar.
  - Exportação e importação de **Backup JSON versionado (`schemaVersion: 1`)** com validação e opção de **Mesclar** ou **Substituir**, mais alerta discreto após 30 dias sem backup.

## 🗂️ Arquitetura Modular

```text
src/
├── context/        # Estado global, autenticação e troca de adapter (AppContext)
├── firebase/       # Inicialização do Firebase Auth e Firestore com cache offline
├── modules/        # Módulos independentes por funcionalidade
│   ├── auth/       # LoginScreen, MigrationModal e SyncStatusBadge
│   ├── cars/       # Cadastro e seleção de veículos
│   ├── fuel/       # Abastecimentos e métricas de consumo
│   ├── maintenance/# Manutenções e alertas de vencimento
│   ├── dashboard/  # Tela inicial e gráficos SVG nativos
│   └── backup/     # Exportação/importação JSON e diagnóstico de storage
├── storage/        # IStorageAdapter, IndexedDBStorageAdapter, FirestoreAdapter e migrationService
├── types/          # Contratos TypeScript e schemaVersion
└── utils/          # Cálculos puros (consumo, lembretes, validações) e formatação pt-BR
```

## 🚀 Como rodar localmente

```bash
# 1. Copiar e preencher variáveis do Firebase (opcional para modo nuvem)
cp .env.example .env

# 2. Instalar dependências
npm install

# 3. Rodar servidor de desenvolvimento
npm run dev

# 4. Executar testes automatizados
npm test

# 5. Gerar build de produção
npm run build
```

## 🔒 Regras do Firestore

As regras de segurança para `match /users/{uid}/carro/app/{subcollection}/{docId}` estão documentadas em [`firestore.rules`](file:///c:/Users/Usuario/Desktop/Github/meu-carro/firestore.rules). Cole o bloco dentro do seu `firestore.rules` do projeto `meu-treino-2007` mantendo as regras dos outros apps intactas.

## 🌐 Deploy no GitHub Pages

O projeto está configurado com `base: '/'` no [`vite.config.ts`](file:///c:/Users/Usuario/Desktop/Github/meu-carro/vite.config.ts) (publicado na raiz do domínio próprio `carro.taniguchi.dev`) e conta com o workflow [`.github/workflows/deploy.yml`](file:///c:/Users/Usuario/Desktop/Github/meu-carro/.github/workflows/deploy.yml):

1. Cadastre os Secrets `VITE_FIREBASE_*` em **Settings → Secrets and variables → Actions** no repositório `ianrtaniguchi/meu-carro`.
2. Suba o código para a branch `main`.
3. No GitHub, em **Settings → Pages → Build and deployment > Source**, selecione **GitHub Actions**.

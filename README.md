# Music Archive

Enciclopédia musical de artistas, bandas e discografias construída com **Vue 3.5.48** (`<script setup lang="ts">`, Composition API + composables) e **TypeScript**, consumindo a **MusicBrainz API** (pública e sem chave de API).

![Captura de tela do Music Archive](docs/screenshot.png)

## Funcionalidades

- **Busca de artistas e bandas** via `/ws/2/artist/?query=...&fmt=json`, com sugestões rápidas.
- **Filtros por tipo** (pessoa, banda/grupo etc.) **e por país**, com nomes de países e tipos em pt-BR.
- **Detalhes do artista**: tipo, país, origem, período de atividade e tags.
- **Linha do tempo da discografia** via `/ws/2/release-group/?artist=...&fmt=json`, agrupada por década, com capas do Cover Art Archive e filtro por tipo (álbuns, EPs, singles, outros).
- **Coleção de artistas favoritos** persistida no `localStorage`.
- **Nova tentativa automática** quando o MusicBrainz responde 503 (servidor ocupado), além de estados de carregamento, erro com nova tentativa manual e estado vazio.

## Stack

- **Vue 3.5.48** (Composition API + `<script setup lang="ts">`)
- **TypeScript 6** (modo estrito + `vue-tsc`)
- **Vite 8** + `@vitejs/plugin-vue`
- **Vitest 5** + `@vue/test-utils` + jsdom (testes com `fetch` mockado)
- **ESLint 10** + `eslint-plugin-vue` + `typescript-eslint`
- **GitHub Actions** (CI em Node 22: lint, testes e build)

## Estrutura de pastas

```text
src/
├── components/
│   ├── ArtistCard.vue
│   ├── DiscographyTimeline.vue
│   └── StatePanel.vue
├── composables/
│   └── useFavoriteArtists.ts
├── services/
│   └── musicbrainzApi.ts
├── types/
│   └── music.ts
├── App.vue
├── main.ts
└── style.css
```

## Como rodar

```bash
npm install
npm run dev      # servidor de desenvolvimento
npm run lint     # ESLint
npm test         # testes unitários e de componente
npm run build    # checagem de tipos + build de produção
npm run preview  # pré-visualiza o build
```

## API

- `https://musicbrainz.org/ws/2/artist/?query=...&fmt=json`
- `https://musicbrainz.org/ws/2/release-group/?artist=...&fmt=json`

Nenhuma chave de API é necessária.

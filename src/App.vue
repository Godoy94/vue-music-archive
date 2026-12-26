<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import ArtistCard from "./components/ArtistCard.vue";
import DiscographyTimeline from "./components/DiscographyTimeline.vue";
import StatePanel from "./components/StatePanel.vue";
import { useFavoriteArtists } from "./composables/useFavoriteArtists";
import {
  collectCountries,
  collectTypes,
  countryFlag,
  fetchReleaseGroups,
  filterArtists,
  lifeSpanLabel,
  searchArtists,
  typeLabel,
} from "./services/musicbrainzApi";
import type { Artist, ReleaseGroup } from "./types/music";

const SUGGESTIONS = ["Legião Urbana", "Daft Punk", "Elis Regina", "Radiohead", "Anitta", "Queen"];

const query = ref("Legião Urbana");
const activeQuery = ref("");
const artists = ref<Artist[]>([]);
const loading = ref(false);
const error = ref("");
const typeFilter = ref("");
const countryFilter = ref("");

const selected = ref<Artist | null>(null);
const releases = ref<ReleaseGroup[]>([]);
const releasesLoading = ref(false);
const releasesError = ref("");

const { favorites, count: favoriteCount, isFavorite, toggle, remove, clear } = useFavoriteArtists();

const filteredArtists = computed(() => filterArtists(artists.value, typeFilter.value, countryFilter.value));
const types = computed(() => collectTypes(artists.value));
const countries = computed(() => collectCountries(artists.value));
const albumCount = computed(() => releases.value.filter((group) => group.primaryType === "Album").length);

let searchRequest = 0;
async function runSearch(term: string) {
  const clean = term.trim();
  if (!clean) return;
  const id = ++searchRequest;
  activeQuery.value = clean;
  loading.value = true;
  error.value = "";
  typeFilter.value = "";
  countryFilter.value = "";
  try {
    const data = await searchArtists(clean);
    if (id !== searchRequest) return;
    artists.value = data;
    if (data.length > 0) {
      void selectArtist(data[0]);
    } else {
      selected.value = null;
      releases.value = [];
    }
  } catch (err) {
    if (id !== searchRequest) return;
    artists.value = [];
    error.value = err instanceof Error ? err.message : "Erro inesperado ao buscar artistas.";
  } finally {
    if (id === searchRequest) loading.value = false;
  }
}

function submitSearch() {
  void runSearch(query.value);
}

function useSuggestion(term: string) {
  query.value = term;
  void runSearch(term);
}

let releaseRequest = 0;
async function selectArtist(artist: Artist) {
  const id = ++releaseRequest;
  selected.value = artist;
  releasesLoading.value = true;
  releasesError.value = "";
  releases.value = [];
  try {
    const data = await fetchReleaseGroups(artist.id);
    if (id !== releaseRequest) return;
    releases.value = data;
  } catch (err) {
    if (id !== releaseRequest) return;
    releasesError.value = err instanceof Error ? err.message : "Erro ao carregar a discografia.";
  } finally {
    if (id === releaseRequest) releasesLoading.value = false;
  }
}

function retryReleases() {
  if (selected.value) void selectArtist(selected.value);
}

function toggleFavorite(artist: { id: string; name: string; type: string; country: string }) {
  toggle({ id: artist.id, name: artist.name, type: artist.type, country: artist.country });
}

function openFavorite(favorite: { id: string; name: string; type: string; country: string }) {
  const known = artists.value.find((artist) => artist.id === favorite.id);
  void selectArtist(
    known ?? {
      id: favorite.id,
      name: favorite.name,
      sortName: favorite.name,
      type: favorite.type,
      country: favorite.country,
      area: "",
      beginArea: "",
      disambiguation: "",
      begin: "",
      end: "",
      ended: false,
      tags: [],
      score: 0,
    },
  );
}

function clearFilters() {
  typeFilter.value = "";
  countryFilter.value = "";
}

onMounted(() => {
  void runSearch(query.value);
});
</script>

<template>
  <div class="app-shell">
    <header class="hero">
      <div class="container hero-inner">
        <div class="brand">
          <span class="brand-mark" aria-hidden="true">🎧</span>
          <div>
            <p class="eyebrow">MusicBrainz · enciclopédia musical aberta</p>
            <h1>Music Archive</h1>
          </div>
        </div>
        <p class="hero-text">
          Enciclopédia de artistas, bandas e discografias: busque artistas, filtre por tipo e país,
          explore a linha do tempo de álbuns e monte sua coleção de favoritos.
        </p>
        <form class="search" role="search" @submit.prevent="submitSearch">
          <label class="sr-only" for="artist-search">Buscar artista ou banda</label>
          <input
            id="artist-search"
            v-model="query"
            type="search"
            placeholder="Ex.: Legião Urbana, Daft Punk, Elis Regina…"
            autocomplete="off"
            data-testid="search-input"
          />
          <button type="submit" class="btn btn-primary" data-testid="search-button">Buscar</button>
        </form>
        <div class="suggestions">
          <span class="muted small">Sugestões:</span>
          <button v-for="term in SUGGESTIONS" :key="term" type="button" class="chip" @click="useSuggestion(term)">
            {{ term }}
          </button>
        </div>
      </div>
    </header>

    <main class="container layout">
      <section class="results" aria-labelledby="results-title">
        <div class="section-head">
          <h2 id="results-title">
            {{ activeQuery ? 'Artistas para “' + activeQuery + '”' : "Artistas" }}
          </h2>
          <span v-if="!loading && !error" class="muted small">{{ filteredArtists.length }} de {{ artists.length }}</span>
        </div>

        <div v-if="artists.length && !loading" class="filters" data-testid="artist-filters">
          <label>
            <span class="sr-only">Filtrar por tipo</span>
            <select v-model="typeFilter" data-testid="type-filter">
              <option value="">Todos os tipos</option>
              <option v-for="type in types" :key="type" :value="type">{{ typeLabel(type) }}</option>
            </select>
          </label>
          <label>
            <span class="sr-only">Filtrar por país</span>
            <select v-model="countryFilter" data-testid="country-filter">
              <option value="">Todos os países</option>
              <option v-for="country in countries" :key="country.code" :value="country.code">{{ country.label }}</option>
            </select>
          </label>
        </div>

        <StatePanel v-if="loading" kind="loading" message="Buscando artistas no MusicBrainz…" />
        <StatePanel
          v-else-if="error"
          kind="error"
          :message="error"
          data-testid="search-error"
          @retry="runSearch(activeQuery)"
        />
        <StatePanel
          v-else-if="artists.length === 0"
          kind="empty"
          :message="'Nenhum artista encontrado para “' + activeQuery + '”.'"
          data-testid="search-empty"
        />
        <StatePanel
          v-else-if="filteredArtists.length === 0"
          kind="empty"
          message="Nenhum artista corresponde aos filtros selecionados."
          data-testid="filters-empty"
        />
        <div v-else class="artist-list" data-testid="artist-list">
          <ArtistCard
            v-for="artist in filteredArtists"
            :key="artist.id"
            :artist="artist"
            :active="selected?.id === artist.id"
            :favorite="isFavorite(artist.id)"
            @select="selectArtist"
            @toggle-favorite="toggleFavorite"
          />
        </div>
        <button
          v-if="filteredArtists.length === 0 && artists.length > 0 && !loading"
          type="button"
          class="link-btn"
          @click="clearFilters"
        >
          Limpar filtros
        </button>
      </section>

      <section class="detail" aria-labelledby="detail-title">
        <div v-if="selected" class="card artist-detail" data-testid="artist-detail">
          <div class="detail-head">
            <div>
              <p class="eyebrow">{{ typeLabel(selected.type) }}</p>
              <h2 id="detail-title">{{ selected.name }}</h2>
              <p v-if="selected.disambiguation" class="muted">{{ selected.disambiguation }}</p>
            </div>
            <button
              type="button"
              class="btn"
              :class="isFavorite(selected.id) ? 'btn-fav-on' : 'btn-primary'"
              :aria-pressed="isFavorite(selected.id)"
              data-testid="detail-favorite"
              @click="toggleFavorite(selected)"
            >
              {{ isFavorite(selected.id) ? "★ Na coleção" : "☆ Adicionar à coleção" }}
            </button>
          </div>
          <dl class="meta-grid">
            <div>
              <dt>País / área</dt>
              <dd>{{ countryFlag(selected.country) }} {{ selected.area || "Não informado" }}</dd>
            </div>
            <div v-if="selected.beginArea">
              <dt>Origem</dt>
              <dd>{{ selected.beginArea }}</dd>
            </div>
            <div>
              <dt>Período</dt>
              <dd>{{ lifeSpanLabel(selected) }}</dd>
            </div>
            <div>
              <dt>Lançamentos</dt>
              <dd>{{ releasesLoading ? "…" : releases.length + " (" + albumCount + " álbuns)" }}</dd>
            </div>
          </dl>
          <div v-if="selected.tags.length" class="tag-row">
            <span v-for="tag in selected.tags" :key="tag" class="tag tag-soft">#{{ tag }}</span>
          </div>
          <a
            class="link-btn"
            :href="'https://musicbrainz.org/artist/' + selected.id"
            target="_blank"
            rel="noopener noreferrer"
          >
            Ver no MusicBrainz ↗
          </a>

          <h3 class="disco-title">Linha do tempo da discografia</h3>
          <StatePanel v-if="releasesLoading" kind="loading" message="Carregando discografia…" />
          <StatePanel
            v-else-if="releasesError"
            kind="error"
            :message="releasesError"
            data-testid="releases-error"
            @retry="retryReleases"
          />
          <StatePanel
            v-else-if="releases.length === 0"
            kind="empty"
            message="Nenhum lançamento registrado para este artista."
          />
          <DiscographyTimeline v-else :key="selected.id" :groups="releases" />
        </div>
        <StatePanel v-else kind="empty" message="Selecione um artista para ver a discografia." />

        <section class="card favorites" aria-labelledby="favorites-title">
          <div class="section-head">
            <h2 id="favorites-title">Minha coleção ({{ favoriteCount }})</h2>
            <button v-if="favorites.length" type="button" class="link-btn" @click="clear">Limpar</button>
          </div>
          <ul v-if="favorites.length" class="favorite-list" data-testid="favorite-list">
            <li v-for="favorite in favorites" :key="favorite.id">
              <button type="button" class="favorite-item" @click="openFavorite(favorite)">
                <strong>{{ favorite.name }}</strong>
                <span class="muted small">{{ typeLabel(favorite.type) }} · {{ countryFlag(favorite.country) }}</span>
              </button>
              <button
                type="button"
                class="icon-btn"
                :aria-label="'Remover ' + favorite.name + ' da coleção'"
                @click="remove(favorite.id)"
              >
                ×
              </button>
            </li>
          </ul>
          <StatePanel v-else kind="empty" message="Sua coleção está vazia. Favorite artistas para vê-los aqui." />
        </section>
      </section>
    </main>

    <footer class="footer">
      <div class="container">
        Dados do
        <a href="https://musicbrainz.org" target="_blank" rel="noopener noreferrer">MusicBrainz</a>
        e capas do Cover Art Archive. Respeite o limite de uso da API.
      </div>
    </footer>
  </div>
</template>

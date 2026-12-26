<script setup lang="ts">
import { countryFlag, typeLabel } from "../services/musicbrainzApi";
import type { Artist } from "../types/music";

defineProps<{
  artist: Artist;
  active: boolean;
  favorite: boolean;
}>();

const emit = defineEmits<{ select: [artist: Artist]; toggleFavorite: [artist: Artist] }>();

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
</script>

<template>
  <article class="artist-card" :class="{ active }" data-testid="artist-card">
    <button type="button" class="artist-open" @click="emit('select', artist)">
      <span class="avatar" aria-hidden="true">{{ initials(artist.name) }}</span>
      <span class="artist-text">
        <strong>{{ artist.name }}</strong>
        <small v-if="artist.disambiguation" class="muted">{{ artist.disambiguation }}</small>
        <span class="artist-meta">
          <span class="tag">{{ typeLabel(artist.type) }}</span>
          <span class="muted small">{{ countryFlag(artist.country) }} {{ artist.area }}</span>
        </span>
        <span v-if="artist.tags.length" class="muted small">{{ artist.tags.slice(0, 3).join(" · ") }}</span>
      </span>
    </button>
    <button
      type="button"
      class="fav-btn"
      :class="{ on: favorite }"
      :aria-pressed="favorite"
      :aria-label="favorite ? `Remover ${artist.name} dos favoritos` : `Adicionar ${artist.name} aos favoritos`"
      @click="emit('toggleFavorite', artist)"
    >
      {{ favorite ? "★" : "☆" }}
    </button>
  </article>
</template>

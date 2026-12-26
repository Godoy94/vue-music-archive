<script setup lang="ts">
import { computed, ref } from "vue";
import { coverArtUrl, filterReleaseGroups, formatPartialDate, groupByDecade, releaseTypeLabel } from "../services/musicbrainzApi";
import type { ReleaseFilter, ReleaseGroup } from "../types/music";

const props = defineProps<{ groups: ReleaseGroup[] }>();

const filter = ref<ReleaseFilter>("all");
const brokenCovers = ref<Set<string>>(new Set());

const FILTERS: { key: ReleaseFilter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "Album", label: "Álbuns" },
  { key: "EP", label: "EPs" },
  { key: "Single", label: "Singles" },
  { key: "other", label: "Outros" },
];

const filtered = computed(() => filterReleaseGroups(props.groups, filter.value));
const decades = computed(() => groupByDecade(filtered.value));

function countFor(key: ReleaseFilter): number {
  return filterReleaseGroups(props.groups, key).length;
}

function markBroken(id: string) {
  brokenCovers.value = new Set([...brokenCovers.value, id]);
}
</script>

<template>
  <div class="discography" data-testid="discography">
    <div class="segmented" role="group" aria-label="Filtrar discografia por tipo">
      <button
        v-for="item in FILTERS"
        :key="item.key"
        type="button"
        :class="{ active: filter === item.key }"
        :aria-pressed="filter === item.key"
        :data-testid="`release-filter-${item.key}`"
        @click="filter = item.key"
      >
        {{ item.label }} <small>({{ countFor(item.key) }})</small>
      </button>
    </div>

    <p v-if="filtered.length === 0" class="muted empty-note" data-testid="discography-empty">
      Nenhum lançamento deste tipo na discografia.
    </p>

    <div v-for="group in decades" :key="group.decade" class="decade">
      <h4 class="decade-title">{{ group.decade }}</h4>
      <ol class="timeline">
        <li v-for="item in group.items" :key="item.id" class="timeline-item">
          <div class="cover">
            <img
              v-if="!brokenCovers.has(item.id)"
              :src="coverArtUrl(item.id)"
              :alt="`Capa de ${item.title}`"
              loading="lazy"
              @error="markBroken(item.id)"
            />
            <span v-else aria-hidden="true">💿</span>
          </div>
          <div class="timeline-text">
            <strong>{{ item.title }}</strong>
            <small v-if="item.disambiguation" class="muted">{{ item.disambiguation }}</small>
            <span class="timeline-meta">
              <span class="tag">{{ releaseTypeLabel(item.primaryType) }}</span>
              <span v-for="secondary in item.secondaryTypes" :key="secondary" class="tag tag-soft">{{ secondary }}</span>
              <span class="muted small">{{ formatPartialDate(item.firstReleaseDate) || "Data desconhecida" }}</span>
            </span>
          </div>
        </li>
      </ol>
    </div>
  </div>
</template>

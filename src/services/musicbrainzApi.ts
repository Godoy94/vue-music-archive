import type { Artist, ReleaseFilter, ReleaseGroup } from "../types/music";

export const MUSICBRAINZ_BASE = "https://musicbrainz.org/ws/2";

export const TYPE_LABELS_PT: Record<string, string> = {
  Person: "Pessoa",
  Group: "Banda / Grupo",
  Orchestra: "Orquestra",
  Choir: "Coral",
  Character: "Personagem",
  Other: "Outro",
};

export const RELEASE_TYPE_LABELS_PT: Record<string, string> = {
  Album: "Álbum",
  EP: "EP",
  Single: "Single",
  Broadcast: "Transmissão",
  Other: "Outro",
};

export const COUNTRY_NAMES_PT: Record<string, string> = {
  BR: "Brasil",
  US: "Estados Unidos",
  GB: "Reino Unido",
  FR: "França",
  DE: "Alemanha",
  CA: "Canadá",
  AU: "Austrália",
  JP: "Japão",
  IT: "Itália",
  ES: "Espanha",
  PT: "Portugal",
  AR: "Argentina",
  MX: "México",
  SE: "Suécia",
  IE: "Irlanda",
  NL: "Países Baixos",
  KR: "Coreia do Sul",
  JM: "Jamaica",
  IS: "Islândia",
  NO: "Noruega",
  FI: "Finlândia",
  DK: "Dinamarca",
  BE: "Bélgica",
  CH: "Suíça",
  CO: "Colômbia",
  CL: "Chile",
  NZ: "Nova Zelândia",
  PL: "Polônia",
  RU: "Rússia",
  ZA: "África do Sul",
  IN: "Índia",
  CU: "Cuba",
  AT: "Áustria",
};

interface RawArea {
  name?: string;
}

interface RawArtist {
  id?: string;
  name?: string;
  "sort-name"?: string;
  type?: string | null;
  country?: string | null;
  area?: RawArea | null;
  "begin-area"?: RawArea | null;
  disambiguation?: string | null;
  "life-span"?: { begin?: string | null; end?: string | null; ended?: boolean | null } | null;
  tags?: { name?: string; count?: number }[] | null;
  score?: number;
}

interface RawReleaseGroup {
  id?: string;
  title?: string;
  "primary-type"?: string | null;
  "secondary-types"?: string[] | null;
  "first-release-date"?: string | null;
  disambiguation?: string | null;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { signal, headers: { Accept: "application/json" } });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("Não foi possível conectar ao MusicBrainz. Verifique sua conexão.");
  }
  for (let attempt = 0; attempt < 3 && (response.status === 503 || response.status === 429); attempt += 1) {
    await delay(1000 * (attempt + 1), signal);
    try {
      response = await fetch(url, { signal, headers: { Accept: "application/json" } });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      throw new ApiError("Não foi possível conectar ao MusicBrainz. Verifique sua conexão.");
    }
  }
  if (response.status === 503 || response.status === 429) {
    throw new ApiError("O MusicBrainz está ocupado no momento (limite de requisições). Tente novamente em alguns segundos.", 503);
  }
  if (!response.ok) {
    throw new ApiError(`O MusicBrainz respondeu com erro (HTTP ${response.status}).`, response.status);
  }
  return (await response.json()) as T;
}

export function escapeLucene(term: string): string {
  return term.replace(/([+\-!(){}\[\]^"~*?:\\/]|&&|\|\|)/g, "\\$1");
}

export function buildArtistQuery(term: string): string {
  const clean = term.trim();
  return `artist:"${clean.replace(/"/g, "")}" OR ${escapeLucene(clean)}`;
}

export function countryName(code: string, areaName?: string): string {
  if (!code) return areaName || "País não informado";
  return COUNTRY_NAMES_PT[code] ?? areaName ?? code;
}

export function countryFlag(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return "🌐";
  const points = [...code].map((char) => 0x1f1e6 + char.charCodeAt(0) - 65);
  return String.fromCodePoint(...points);
}

export function typeLabel(type: string): string {
  if (!type) return "Tipo não informado";
  return TYPE_LABELS_PT[type] ?? type;
}

export function releaseTypeLabel(type: string): string {
  if (!type) return "Sem tipo";
  return RELEASE_TYPE_LABELS_PT[type] ?? type;
}

export function normalizeArtist(raw: RawArtist): Artist | null {
  if (!raw.id || !raw.name) return null;
  const country = raw.country ?? "";
  return {
    id: raw.id,
    name: raw.name,
    sortName: raw["sort-name"] ?? raw.name,
    type: raw.type ?? "",
    country,
    area: countryName(country, raw.area?.name),
    beginArea: raw["begin-area"]?.name ?? "",
    disambiguation: raw.disambiguation ?? "",
    begin: raw["life-span"]?.begin ?? "",
    end: raw["life-span"]?.end ?? "",
    ended: Boolean(raw["life-span"]?.ended),
    tags: (raw.tags ?? [])
      .filter((tag) => (tag.count ?? 0) > 0 && tag.name)
      .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
      .map((tag) => tag.name as string)
      .slice(0, 5),
    score: raw.score ?? 0,
  };
}

export function extractYear(date: string): number | null {
  const match = /^(\d{4})/.exec(date);
  return match ? Number.parseInt(match[1], 10) : null;
}

export function normalizeReleaseGroup(raw: RawReleaseGroup): ReleaseGroup | null {
  if (!raw.id || !raw.title) return null;
  const firstReleaseDate = raw["first-release-date"] ?? "";
  return {
    id: raw.id,
    title: raw.title,
    primaryType: raw["primary-type"] ?? "",
    secondaryTypes: raw["secondary-types"] ?? [],
    firstReleaseDate,
    year: extractYear(firstReleaseDate),
    disambiguation: raw.disambiguation ?? "",
  };
}

export async function searchArtists(term: string, signal?: AbortSignal, limit = 24): Promise<Artist[]> {
  const clean = term.trim();
  if (!clean) return [];
  const params = new URLSearchParams({ query: buildArtistQuery(clean), fmt: "json", limit: String(limit) });
  const data = await getJson<{ artists?: RawArtist[] }>(`${MUSICBRAINZ_BASE}/artist/?${params.toString()}`, signal);
  return (data.artists ?? [])
    .map(normalizeArtist)
    .filter((artist): artist is Artist => artist !== null)
    .sort((a, b) => b.score - a.score);
}

export async function fetchReleaseGroups(artistId: string, signal?: AbortSignal, limit = 100): Promise<ReleaseGroup[]> {
  const params = new URLSearchParams({ artist: artistId, fmt: "json", limit: String(limit) });
  const data = await getJson<{ "release-groups"?: RawReleaseGroup[] }>(
    `${MUSICBRAINZ_BASE}/release-group/?${params.toString()}`,
    signal,
  );
  return sortTimeline(
    (data["release-groups"] ?? [])
      .map(normalizeReleaseGroup)
      .filter((group): group is ReleaseGroup => group !== null),
  );
}

export function sortTimeline(groups: ReleaseGroup[]): ReleaseGroup[] {
  return [...groups].sort((a, b) => {
    if (a.firstReleaseDate && b.firstReleaseDate) {
      const cmp = a.firstReleaseDate.localeCompare(b.firstReleaseDate);
      if (cmp !== 0) return cmp;
    } else if (a.firstReleaseDate) {
      return -1;
    } else if (b.firstReleaseDate) {
      return 1;
    }
    return a.title.localeCompare(b.title, "pt-BR");
  });
}

export function filterArtists(artists: Artist[], type: string, country: string): Artist[] {
  return artists.filter((artist) => {
    if (type && artist.type !== type) return false;
    if (country && artist.country !== country) return false;
    return true;
  });
}

export function collectCountries(artists: Artist[]): { code: string; label: string }[] {
  const map = new Map<string, string>();
  for (const artist of artists) {
    if (artist.country) map.set(artist.country, artist.area);
  }
  return [...map.entries()]
    .map(([code, label]) => ({ code, label }))
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
}

export function collectTypes(artists: Artist[]): string[] {
  return Array.from(new Set(artists.map((artist) => artist.type).filter(Boolean))).sort();
}

export function filterReleaseGroups(groups: ReleaseGroup[], filter: ReleaseFilter): ReleaseGroup[] {
  if (filter === "all") return groups;
  if (filter === "other") {
    return groups.filter((group) => !["Album", "EP", "Single"].includes(group.primaryType));
  }
  return groups.filter((group) => group.primaryType === filter);
}

export function formatPartialDate(date: string): string {
  if (!date) return "";
  const [year, month, day] = date.split("-");
  if (day && month) return `${day}/${month}/${year}`;
  if (month) return `${month}/${year}`;
  return year;
}

export function lifeSpanLabel(artist: Pick<Artist, "type" | "begin" | "end" | "ended">): string {
  const startLabel = artist.type === "Group" || artist.type === "Orchestra" || artist.type === "Choir" ? "Formação" : "Nascimento";
  const endLabel = artist.type === "Group" || artist.type === "Orchestra" || artist.type === "Choir" ? "Encerramento" : "Falecimento";
  if (!artist.begin && !artist.end) return "Período não informado";
  const begin = artist.begin ? `${startLabel}: ${formatPartialDate(artist.begin)}` : "";
  const end = artist.end ? `${endLabel}: ${formatPartialDate(artist.end)}` : artist.ended ? "Encerrado" : "Em atividade";
  return [begin, end].filter(Boolean).join(" · ");
}

export function coverArtUrl(releaseGroupId: string, size: 250 | 500 = 250): string {
  return `https://coverartarchive.org/release-group/${releaseGroupId}/front-${size}`;
}

export function groupByDecade(groups: ReleaseGroup[]): { decade: string; items: ReleaseGroup[] }[] {
  const map = new Map<string, ReleaseGroup[]>();
  for (const group of groups) {
    const key = group.year === null ? "Sem data" : `Anos ${Math.floor(group.year / 10) * 10}`;
    const list = map.get(key) ?? [];
    list.push(group);
    map.set(key, list);
  }
  return [...map.entries()].map(([decade, items]) => ({ decade, items }));
}

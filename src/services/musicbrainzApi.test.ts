import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  buildArtistQuery,
  collectCountries,
  collectTypes,
  countryFlag,
  countryName,
  coverArtUrl,
  escapeLucene,
  extractYear,
  fetchReleaseGroups,
  filterArtists,
  filterReleaseGroups,
  formatPartialDate,
  groupByDecade,
  lifeSpanLabel,
  normalizeArtist,
  normalizeReleaseGroup,
  releaseTypeLabel,
  searchArtists,
  sortTimeline,
  typeLabel,
} from "./musicbrainzApi";
import type { Artist, ReleaseGroup } from "../types/music";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const rawLegiao = {
  id: "47685be0-926f-4be9-b1ae-e32da47a3b99",
  name: "Legião Urbana",
  "sort-name": "Legião Urbana",
  type: "Group",
  country: "BR",
  area: { name: "Brazil" },
  "begin-area": { name: "Brasília" },
  "life-span": { begin: "1982", end: "1996", ended: true },
  tags: [
    { count: 1, name: "rock" },
    { count: 3, name: "pop rock" },
    { count: 0, name: "ignorada" },
  ],
  score: 100,
};

function artist(partial: Partial<Artist>): Artist {
  return {
    id: "x",
    name: "X",
    sortName: "X",
    type: "",
    country: "",
    area: "",
    beginArea: "",
    disambiguation: "",
    begin: "",
    end: "",
    ended: false,
    tags: [],
    score: 0,
    ...partial,
  };
}

function group(partial: Partial<ReleaseGroup>): ReleaseGroup {
  return {
    id: partial.title ?? "g",
    title: "G",
    primaryType: "Album",
    secondaryTypes: [],
    firstReleaseDate: "",
    year: null,
    disambiguation: "",
    ...partial,
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("consultas", () => {
  it("escapa caracteres especiais do Lucene", () => {
    expect(escapeLucene("AC/DC")).toBe("AC\\/DC");
    expect(escapeLucene("rock: pop")).toBe("rock\\: pop");
    expect(escapeLucene("simples")).toBe("simples");
  });

  it("monta a consulta de artista", () => {
    expect(buildArtistQuery(" Daft Punk ")).toBe('artist:"Daft Punk" OR Daft Punk');
    expect(buildArtistQuery('a"b')).toBe('artist:"ab" OR a\\"b');
  });
});

describe("normalização", () => {
  it("normaliza um artista completo", () => {
    expect(normalizeArtist(rawLegiao)).toMatchObject({
      name: "Legião Urbana",
      type: "Group",
      country: "BR",
      area: "Brasil",
      beginArea: "Brasília",
      begin: "1982",
      end: "1996",
      ended: true,
      tags: ["pop rock", "rock"],
    });
  });

  it("descarta artistas sem id ou nome e preenche padrões", () => {
    expect(normalizeArtist({ name: "Sem id" })).toBeNull();
    expect(normalizeArtist({ id: "1", name: "Sem tipo" })).toMatchObject({ type: "", area: "País não informado", tags: [] });
  });

  it("normaliza grupos de lançamento e extrai o ano", () => {
    expect(
      normalizeReleaseGroup({ id: "r1", title: "Dois", "primary-type": "Album", "first-release-date": "1986-07" }),
    ).toMatchObject({ title: "Dois", primaryType: "Album", year: 1986 });
    expect(normalizeReleaseGroup({ title: "sem id" })).toBeNull();
    expect(extractYear("")).toBeNull();
    expect(extractYear("1997-01-20")).toBe(1997);
  });

  it("traduz tipos, países e gera bandeiras", () => {
    expect(typeLabel("Group")).toBe("Banda / Grupo");
    expect(typeLabel("")).toBe("Tipo não informado");
    expect(releaseTypeLabel("Album")).toBe("Álbum");
    expect(releaseTypeLabel("")).toBe("Sem tipo");
    expect(countryName("FR")).toBe("França");
    expect(countryName("", "Europe")).toBe("Europe");
    expect(countryName("ZZ", "Zeta")).toBe("Zeta");
    expect(countryFlag("BR")).toBe("🇧🇷");
    expect(countryFlag("")).toBe("🌐");
  });
});

describe("chamadas à API", () => {
  it("busca artistas e ordena por relevância", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ artists: [{ ...rawLegiao, id: "b", name: "Outro", score: 50 }, rawLegiao] }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const result = await searchArtists("Legião Urbana");
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain("https://musicbrainz.org/ws/2/artist/?query=");
    expect(url).toContain("fmt=json");
    expect(result.map((item) => item.name)).toEqual(["Legião Urbana", "Outro"]);
  });

  it("não chama a rede para busca vazia", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await searchArtists("  ")).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("trata limite de requisições (503) e falhas de rede", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({}, 503)));
    const busy = expect(searchArtists("queen")).rejects.toThrow("limite de requisições");
    await vi.runAllTimersAsync();
    await busy;
    vi.useRealTimers();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({}, 500)));
    await expect(searchArtists("queen")).rejects.toMatchObject({ status: 500 });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    await expect(searchArtists("queen")).rejects.toBeInstanceOf(ApiError);
  });

  it("busca a discografia em ordem cronológica", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        "release-groups": [
          { id: "2", title: "Discovery", "primary-type": "Album", "first-release-date": "2001-02-26" },
          { id: "1", title: "Homework", "primary-type": "Album", "first-release-date": "1997-01-20" },
          { id: "3", title: "Sem data" },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const groups = await fetchReleaseGroups("abc");
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      "https://musicbrainz.org/ws/2/release-group/?artist=abc&fmt=json&limit=100",
    );
    expect(groups.map((item) => item.title)).toEqual(["Homework", "Discovery", "Sem data"]);
  });
});

describe("filtros e linha do tempo", () => {
  const list = [
    artist({ id: "1", type: "Group", country: "BR", area: "Brasil" }),
    artist({ id: "2", type: "Person", country: "US", area: "Estados Unidos" }),
    artist({ id: "3", type: "Group", country: "FR", area: "França" }),
    artist({ id: "4", type: "", country: "" }),
  ];

  it("filtra artistas por tipo e país", () => {
    expect(filterArtists(list, "Group", "").map((item) => item.id)).toEqual(["1", "3"]);
    expect(filterArtists(list, "", "US").map((item) => item.id)).toEqual(["2"]);
    expect(filterArtists(list, "Person", "BR")).toEqual([]);
  });

  it("coleta países e tipos distintos", () => {
    expect(collectCountries(list).map((item) => item.label)).toEqual(["Brasil", "Estados Unidos", "França"]);
    expect(collectTypes(list)).toEqual(["Group", "Person"]);
  });

  it("filtra lançamentos por tipo", () => {
    const groups = [
      group({ title: "a", primaryType: "Album" }),
      group({ title: "b", primaryType: "Single" }),
      group({ title: "c", primaryType: "EP" }),
      group({ title: "d", primaryType: "Broadcast" }),
    ];
    expect(filterReleaseGroups(groups, "all")).toHaveLength(4);
    expect(filterReleaseGroups(groups, "Album")).toHaveLength(1);
    expect(filterReleaseGroups(groups, "other").map((item) => item.title)).toEqual(["d"]);
  });

  it("ordena a linha do tempo com datas parciais", () => {
    const sorted = sortTimeline([
      group({ title: "c", firstReleaseDate: "1990" }),
      group({ title: "a", firstReleaseDate: "1984-01-01" }),
      group({ title: "b", firstReleaseDate: "1986-07" }),
    ]);
    expect(sorted.map((item) => item.title)).toEqual(["a", "b", "c"]);
  });

  it("agrupa por década", () => {
    const decades = groupByDecade([
      group({ title: "a", year: 1986 }),
      group({ title: "b", year: 1989 }),
      group({ title: "c", year: 1991 }),
      group({ title: "d", year: null }),
    ]);
    expect(decades.map((item) => [item.decade, item.items.length])).toEqual([
      ["Anos 1980", 2],
      ["Anos 1990", 1],
      ["Sem data", 1],
    ]);
  });

  it("formata datas parciais, períodos e URL de capa", () => {
    expect(formatPartialDate("1986-07-01")).toBe("01/07/1986");
    expect(formatPartialDate("1986-07")).toBe("07/1986");
    expect(formatPartialDate("1986")).toBe("1986");
    expect(lifeSpanLabel({ type: "Group", begin: "1982", end: "1996", ended: true })).toBe(
      "Formação: 1982 · Encerramento: 1996",
    );
    expect(lifeSpanLabel({ type: "Person", begin: "1945-03-17", end: "", ended: false })).toBe(
      "Nascimento: 17/03/1945 · Em atividade",
    );
    expect(lifeSpanLabel({ type: "Person", begin: "", end: "", ended: false })).toBe("Período não informado");
    expect(coverArtUrl("abc")).toBe("https://coverartarchive.org/release-group/abc/front-250");
  });
});

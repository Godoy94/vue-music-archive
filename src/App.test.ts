import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App.vue";
import ArtistCard from "./components/ArtistCard.vue";
import DiscographyTimeline from "./components/DiscographyTimeline.vue";
import StatePanel from "./components/StatePanel.vue";
import type { Artist, ReleaseGroup } from "./types/music";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const artistsResponse = {
  artists: [
    {
      id: "legiao",
      name: "Legião Urbana",
      type: "Group",
      country: "BR",
      "begin-area": { name: "Brasília" },
      "life-span": { begin: "1982", end: "1996", ended: true },
      score: 100,
    },
    { id: "legiao-cover", name: "Legião Cover", type: "Group", country: "PT", score: 80 },
    { id: "renato", name: "Renato Russo", type: "Person", country: "BR", score: 70 },
    { id: "urbana", name: "Urbana", score: 60 },
  ],
};

const discography = {
  "release-groups": [
    { id: "r1", title: "Legião Urbana", "primary-type": "Album", "first-release-date": "1985-01-02" },
    { id: "r2", title: "Dois", "primary-type": "Album", "first-release-date": "1986-07" },
    { id: "r3", title: "Que País É Este", "primary-type": "Album", "first-release-date": "1987" },
    { id: "r4", title: "Será", "primary-type": "Single", "first-release-date": "1985" },
    { id: "r5", title: "Mais do Mesmo", "primary-type": "Album", "secondary-types": ["Compilation"], "first-release-date": "1998" },
  ],
};

interface Options {
  failSearch?: boolean;
  emptySearch?: boolean;
  failReleases?: boolean;
  emptyReleases?: boolean;
}

function mockApi(options: Options = {}) {
  const fetchMock = vi.fn(async (input: string) => {
    const url = String(input);
    if (url.includes("/artist/?")) {
      if (options.failSearch) return jsonResponse({}, 503);
      if (options.emptySearch) return jsonResponse({ artists: [] });
      return jsonResponse(artistsResponse);
    }
    if (url.includes("/release-group/")) {
      if (options.failReleases) return jsonResponse({}, 500);
      if (options.emptyReleases) return jsonResponse({ "release-groups": [] });
      return jsonResponse(discography);
    }
    return jsonResponse({}, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function mountApp(options: Options = {}) {
  const fetchMock = mockApi(options);
  const wrapper = mount(App);
  await flushPromises();
  await flushPromises();
  return { wrapper, fetchMock };
}

describe("App", () => {
  it("busca o artista inicial e mostra a discografia", async () => {
    const { wrapper, fetchMock } = await mountApp();
    expect(wrapper.find("h1").text()).toBe("Music Archive");
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/artist/?"))).toBe(true);
    expect(wrapper.findAll('[data-testid="artist-card"]')).toHaveLength(4);
    const detail = wrapper.get('[data-testid="artist-detail"]');
    expect(detail.get("h2").text()).toBe("Legião Urbana");
    expect(detail.text()).toContain("Formação: 1982");
    expect(detail.text()).toContain("5 (4 álbuns)");
    expect(wrapper.get('[data-testid="discography"]').findAll(".timeline-item")).toHaveLength(5);
  });

  it("filtra artistas por tipo", async () => {
    const { wrapper } = await mountApp();
    await wrapper.get('[data-testid="type-filter"]').setValue("Person");
    const cards = wrapper.findAll('[data-testid="artist-card"]');
    expect(cards).toHaveLength(1);
    expect(cards[0].text()).toContain("Renato Russo");
  });

  it("filtra artistas por país e mostra vazio quando não há correspondência", async () => {
    const { wrapper } = await mountApp();
    await wrapper.get('[data-testid="country-filter"]').setValue("PT");
    expect(wrapper.findAll('[data-testid="artist-card"]')).toHaveLength(1);

    await wrapper.get('[data-testid="type-filter"]').setValue("Person");
    expect(wrapper.get('[data-testid="filters-empty"]').text()).toContain("Nenhum artista corresponde");
    await wrapper.get(".results > .link-btn").trigger("click");
    expect(wrapper.findAll('[data-testid="artist-card"]')).toHaveLength(4);
  });

  it("seleciona outro artista da lista", async () => {
    const { wrapper, fetchMock } = await mountApp();
    const card = wrapper.findAll(".artist-open").find((item) => item.text().includes("Renato Russo"));
    await card?.trigger("click");
    await flushPromises();
    expect(wrapper.get('[data-testid="artist-detail"] h2').text()).toBe("Renato Russo");
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("artist=renato"))).toBe(true);
  });

  it("pesquisa por sugestão", async () => {
    const { wrapper, fetchMock } = await mountApp();
    const chip = wrapper.findAll(".chip").find((item) => item.text() === "Daft Punk");
    await chip?.trigger("click");
    await flushPromises();
    expect(fetchMock.mock.calls.some(([url]) => decodeURIComponent(String(url).replace(/\+/g, " ")).includes("Daft Punk"))).toBe(true);
    expect(wrapper.text()).toContain("Artistas para “Daft Punk”");
  });

  it("mostra estado vazio quando não há artistas", async () => {
    const { wrapper } = await mountApp({ emptySearch: true });
    expect(wrapper.get('[data-testid="search-empty"]').text()).toContain("Nenhum artista encontrado");
  });

  it("mostra erro de busca com nova tentativa", async () => {
    vi.useFakeTimers();
    const { wrapper } = await mountApp({ failSearch: true });
    await vi.runAllTimersAsync();
    await flushPromises();
    vi.useRealTimers();
    const error = wrapper.get('[data-testid="search-error"]');
    expect(error.text()).toContain("limite de requisições");
    await error.get("button").trigger("click");
    await flushPromises();
    expect(wrapper.find('[data-testid="search-error"]').exists()).toBe(true);
  });

  it("mostra erro da discografia", async () => {
    const { wrapper } = await mountApp({ failReleases: true });
    expect(wrapper.get('[data-testid="releases-error"]').text()).toContain("HTTP 500");
  });

  it("mostra discografia vazia", async () => {
    const { wrapper } = await mountApp({ emptyReleases: true });
    expect(wrapper.text()).toContain("Nenhum lançamento registrado");
  });

  it("adiciona e remove artistas da coleção", async () => {
    const { wrapper } = await mountApp();
    await wrapper.get('[data-testid="detail-favorite"]').trigger("click");
    expect(wrapper.get('[data-testid="favorite-list"]').text()).toContain("Legião Urbana");
    expect(wrapper.get('[data-testid="detail-favorite"]').text()).toContain("Na coleção");

    await wrapper.get('[aria-label="Remover Legião Urbana da coleção"]').trigger("click");
    expect(wrapper.find('[data-testid="favorite-list"]').exists()).toBe(false);
  });

  it("favorita pelo cartão e abre favorito salvo", async () => {
    localStorage.setItem(
      "vue-music-archive:favorites:v1",
      JSON.stringify([{ id: "queen", name: "Queen", type: "Group", country: "GB" }]),
    );
    const { wrapper, fetchMock } = await mountApp();
    await wrapper.findAll(".fav-btn")[1].trigger("click");
    expect(wrapper.get('[data-testid="favorite-list"]').findAll("li")).toHaveLength(2);

    const queen = wrapper.findAll(".favorite-item").find((item) => item.text().includes("Queen"));
    await queen?.trigger("click");
    await flushPromises();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("artist=queen"))).toBe(true);
    expect(wrapper.get('[data-testid="artist-detail"] h2').text()).toBe("Queen");

    await wrapper.get(".favorites .link-btn").trigger("click");
    expect(wrapper.find('[data-testid="favorite-list"]').exists()).toBe(false);
  });
});

describe("componentes", () => {
  const artist: Artist = {
    id: "a",
    name: "Daft Punk",
    sortName: "Daft Punk",
    type: "Group",
    country: "FR",
    area: "França",
    beginArea: "",
    disambiguation: "",
    begin: "",
    end: "",
    ended: false,
    tags: ["electronic"],
    score: 100,
  };

  it("ArtistCard mostra iniciais e emite eventos", async () => {
    const wrapper = mount(ArtistCard, { props: { artist, active: false, favorite: false } });
    expect(wrapper.get(".avatar").text()).toBe("DP");
    expect(wrapper.text()).toContain("🇫🇷");
    await wrapper.get(".artist-open").trigger("click");
    await wrapper.get(".fav-btn").trigger("click");
    expect(wrapper.emitted("select")).toHaveLength(1);
    expect(wrapper.emitted("toggleFavorite")).toHaveLength(1);
  });

  it("DiscographyTimeline filtra por tipo", async () => {
    const groups: ReleaseGroup[] = [
      { id: "1", title: "Álbum A", primaryType: "Album", secondaryTypes: [], firstReleaseDate: "1997", year: 1997, disambiguation: "" },
      { id: "2", title: "Single B", primaryType: "Single", secondaryTypes: [], firstReleaseDate: "2001", year: 2001, disambiguation: "" },
    ];
    const wrapper = mount(DiscographyTimeline, { props: { groups } });
    expect(wrapper.findAll(".timeline-item")).toHaveLength(2);
    await wrapper.get('[data-testid="release-filter-Single"]').trigger("click");
    expect(wrapper.findAll(".timeline-item")).toHaveLength(1);
    expect(wrapper.text()).toContain("Single B");
    await wrapper.get('[data-testid="release-filter-EP"]').trigger("click");
    expect(wrapper.get('[data-testid="discography-empty"]').text()).toContain("Nenhum lançamento");
  });

  it("DiscographyTimeline troca capa quebrada por ícone", async () => {
    const groups: ReleaseGroup[] = [
      { id: "1", title: "Álbum A", primaryType: "Album", secondaryTypes: [], firstReleaseDate: "1997", year: 1997, disambiguation: "" },
    ];
    const wrapper = mount(DiscographyTimeline, { props: { groups } });
    await wrapper.get(".cover img").trigger("error");
    expect(wrapper.find(".cover img").exists()).toBe(false);
    expect(wrapper.get(".cover").text()).toBe("💿");
  });

  it("StatePanel emite retry", async () => {
    const wrapper = mount(StatePanel, { props: { kind: "error", message: "Falhou" } });
    await wrapper.get("button").trigger("click");
    expect(wrapper.emitted("retry")).toHaveLength(1);
  });
});

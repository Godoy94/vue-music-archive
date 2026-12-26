import { beforeEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { FAVORITES_STORAGE_KEY, readFavorites, useFavoriteArtists } from "./useFavoriteArtists";

beforeEach(() => {
  localStorage.clear();
});

describe("readFavorites", () => {
  it("retorna vazio sem dados ou com dados inválidos", () => {
    expect(readFavorites()).toEqual([]);
    localStorage.setItem(FAVORITES_STORAGE_KEY, "{");
    expect(readFavorites()).toEqual([]);
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify("texto"));
    expect(readFavorites()).toEqual([]);
  });

  it("ignora duplicados e itens inválidos", () => {
    localStorage.setItem(
      FAVORITES_STORAGE_KEY,
      JSON.stringify([{ id: "1", name: "A" }, { id: "1", name: "A" }, { name: "sem id" }, 3]),
    );
    expect(readFavorites()).toEqual([{ id: "1", name: "A", type: "", country: "" }]);
  });
});

describe("useFavoriteArtists", () => {
  it("adiciona no início, detecta e remove", () => {
    const fav = useFavoriteArtists();
    expect(fav.add({ id: "1", name: "A", type: "Group", country: "BR" })).toBe(true);
    expect(fav.add({ id: "1", name: "A", type: "Group", country: "BR" })).toBe(false);
    fav.add({ id: "2", name: "B", type: "Person", country: "US" });
    expect(fav.favorites.value.map((item) => item.id)).toEqual(["2", "1"]);
    expect(fav.isFavorite("1")).toBe(true);
    fav.remove("1");
    expect(fav.count.value).toBe(1);
  });

  it("alterna, limpa e persiste", async () => {
    const fav = useFavoriteArtists();
    expect(fav.toggle({ id: "9", name: "Z", type: "", country: "" })).toBe(true);
    expect(fav.toggle({ id: "9", name: "Z", type: "", country: "" })).toBe(false);
    fav.add({ id: "3", name: "C", type: "", country: "" });
    await nextTick();
    expect(JSON.parse(localStorage.getItem(FAVORITES_STORAGE_KEY) ?? "[]")).toHaveLength(1);
    fav.clear();
    expect(fav.favorites.value).toEqual([]);
  });
});

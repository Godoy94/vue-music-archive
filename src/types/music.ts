export interface Artist {
  id: string;
  name: string;
  sortName: string;
  type: string;
  country: string;
  area: string;
  beginArea: string;
  disambiguation: string;
  begin: string;
  end: string;
  ended: boolean;
  tags: string[];
  score: number;
}

export interface ReleaseGroup {
  id: string;
  title: string;
  primaryType: string;
  secondaryTypes: string[];
  firstReleaseDate: string;
  year: number | null;
  disambiguation: string;
}

export interface FavoriteArtist {
  id: string;
  name: string;
  type: string;
  country: string;
}

export type ReleaseFilter = "all" | "Album" | "EP" | "Single" | "other";

export interface Band {
  id?: string | number;

  headliner: string;
  supportArtists?: string[];
  tourName?: string;

  city: string;
  country?: string;

  date: string;
  venue: string;

  festival?: string;
  photoUrls?: string[];

  status?: 'planned' | 'attended' | 'missed';
}

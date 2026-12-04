import {
  AfterViewInit,
  Component,
  ElementRef,
  ViewChild,
  computed,
  effect,
  inject,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';

import Chart from 'chart.js/auto';
import * as L from 'leaflet';

import { BandService } from '../../band.service';
import { Band } from '../band.model';

@Component({
  selector: 'app-stats',
  standalone: true,
  imports: [],
  templateUrl: './stats.html',
  styleUrl: './stats.css',
})
export class Stats implements AfterViewInit {
  private bandService = inject(BandService);

  @ViewChild('yearChart')
  yearChartRef!: ElementRef<HTMLCanvasElement>;

  @ViewChild('artistChart')
  artistChartRef!: ElementRef<HTMLCanvasElement>;

  private yearChart?: Chart;
  private artistChart?: Chart;

  private map?: L.Map;
  private markersLayer?: L.LayerGroup;

  /*
   * Stores coordinates after they have been fetched.
   * Prevents duplicate geocoding requests during the session.
   */
  private coordinateCache = new Map<string, [number, number]>();

  bands = toSignal(this.bandService.getBands(), {
    initialValue: [],
  });

  attendedBands = computed(() =>
    this.bands().filter((band) => band.status === 'attended' || !band.status),
  );

  constructor() {
    effect(() => {
      const yearData = this.concertsPerYear();

      if (this.yearChart) {
        this.yearChart.data.labels = yearData.map((x) => x.label);
        this.yearChart.data.datasets[0].data = yearData.map((x) => x.count);

        this.yearChart.update();
      }

      const artistData = this.topArtists();

      if (this.artistChart) {
        this.artistChart.data.labels = artistData.map((x) => x.label);

        this.artistChart.data.datasets[0].data = artistData.map((x) => x.count);

        this.artistChart.update();
      }

      void this.updateMapMarkers();
    });
  }

  ngAfterViewInit() {
    const yearData = this.concertsPerYear();

    this.yearChart = new Chart(this.yearChartRef.nativeElement, {
      type: 'bar',

      data: {
        labels: yearData.map((x) => x.label),

        datasets: [
          {
            label: 'Concerts',
            data: yearData.map((x) => x.count),
            borderRadius: 8,
          },
        ],
      },

      options: this.chartOptions,
    });

    const artistData = this.topArtists();

    this.artistChart = new Chart(this.artistChartRef.nativeElement, {
      type: 'bar',

      data: {
        labels: artistData.map((x) => x.label),

        datasets: [
          {
            label: 'Times Seen',
            data: artistData.map((x) => x.count),
            borderRadius: 8,
          },
        ],
      },

      options: this.chartOptions,
    });

    this.initMap();
  }

  chartOptions = {
    responsive: true,
    maintainAspectRatio: false,

    plugins: {
      legend: {
        labels: {
          color: '#bbe1fa',
        },
      },
    },

    scales: {
      x: {
        ticks: {
          color: '#bbe1fa',
        },

        grid: {
          color: 'rgba(187, 225, 250, 0.08)',
        },
      },

      y: {
        beginAtZero: true,

        ticks: {
          color: '#bbe1fa',
          precision: 0,
        },

        grid: {
          color: 'rgba(187, 225, 250, 0.08)',
        },
      },
    },
  };

  /* --------------------------------
     OVERVIEW
  -------------------------------- */

  totalConcerts = computed(() => this.attendedBands().length);

  /* --------------------------------
     ALL ARTISTS
  -------------------------------- */

  allArtists = computed(() =>
    this.attendedBands().flatMap((band) => this.getArtistsFromConcert(band)),
  );

  totalArtistPerformances = computed(() => this.allArtists().length);

  uniqueArtists = computed(
    () => new Set(this.allArtists().map((artist) => artist.toLowerCase())).size,
  );

  /* --------------------------------
     NORMAL CONCERT ARTISTS
  -------------------------------- */

  concertArtists = computed(() =>
    this.attendedBands()
      .filter((band) => !band.festival?.trim())
      .flatMap((band) => this.getArtistsFromConcert(band)),
  );

  concertArtistPerformances = computed(() => this.concertArtists().length);

  uniqueConcertArtists = computed(
    () => new Set(this.concertArtists().map((artist) => artist.toLowerCase())).size,
  );

  /* --------------------------------
     FESTIVAL ARTISTS
  -------------------------------- */

  festivalArtists = computed(() =>
    this.attendedBands()
      .filter((band) => !!band.festival?.trim())
      .flatMap((band) => this.getArtistsFromConcert(band)),
  );

  festivalArtistPerformances = computed(() => this.festivalArtists().length);

  uniqueFestivalArtists = computed(
    () => new Set(this.festivalArtists().map((artist) => artist.toLowerCase())).size,
  );

  /*
   * Artists that only exist in festival records.
   *
   * Example:
   * If Ghost exists both at Sweden Rock and at a
   * normal concert, Ghost is NOT festival-only.
   */
  uniqueFestivalOnlyArtists = computed(() => {
    const concertArtists = new Set(this.concertArtists().map((artist) => artist.toLowerCase()));

    const festivalArtists = new Set(this.festivalArtists().map((artist) => artist.toLowerCase()));

    return [...festivalArtists].filter((artist) => !concertArtists.has(artist)).length;
  });

  /* --------------------------------
     LOCATIONS
  -------------------------------- */

  uniqueCities = computed(
    () =>
      new Set(
        this.attendedBands()
          .map((band) => band.city.trim().toLowerCase())
          .filter(Boolean),
      ).size,
  );

  uniqueVenues = computed(
    () =>
      new Set(
        this.attendedBands()
          .map((band) => band.venue.trim().toLowerCase())
          .filter(Boolean),
      ).size,
  );

  /* --------------------------------
     FESTIVALS
  -------------------------------- */

  festivalVisits = computed(
    () => this.attendedBands().filter((band) => !!band.festival?.trim()).length,
  );

  uniqueFestivals = computed(() => {
    const festivals = this.attendedBands()
      .map((band) => band.festival?.trim())

      .filter((festival): festival is string => !!festival)

      .map((festival) => this.getFestivalName(festival).toLowerCase());

    return new Set(festivals).size;
  });

  private getFestivalName(festival: string): string {
    return festival.replace(/\s+\d{4}$/, '').trim();
  }

  /* --------------------------------
     TOP STATS
  -------------------------------- */

  topArtists = computed(() => this.countArray(this.allArtists()).slice(0, 5));

  topCities = computed(() => this.countBy('city').slice(0, 5));

  topVenues = computed(() => this.countBy('venue').slice(0, 5));

  /* --------------------------------
     FIRST / LATEST
  -------------------------------- */

  latestConcert = computed(
    () => [...this.attendedBands()].sort((a, b) => b.date.localeCompare(a.date))[0],
  );

  firstConcert = computed(
    () => [...this.attendedBands()].sort((a, b) => a.date.localeCompare(b.date))[0],
  );

  /* --------------------------------
     YEAR STATS
  -------------------------------- */

  busiestYear = computed(() => {
    const years = this.attendedBands().map((band) => band.date.slice(0, 4));

    const counts = this.countArray(years);

    return counts[0]?.label ?? 'N/A';
  });

  concertsPerYear = computed(() => {
    const years = this.attendedBands().map((band) => band.date.slice(0, 4));

    return this.countArray(years).sort((a, b) => a.label.localeCompare(b.label));
  });

  busiestYearCount = computed(() => {
    const year = this.busiestYear();

    return this.concertsPerYear().find((item) => item.label === year)?.count ?? 0;
  });

  /* --------------------------------
     ARTIST HELPERS
  -------------------------------- */

  private getArtistsFromConcert(band: Band): string[] {
    return [band.headliner, ...(band.supportArtists ?? [])]
      .filter((artist): artist is string => !!artist)
      .map((artist) => artist.trim())
      .filter(Boolean);
  }

  /* --------------------------------
     MAP
  -------------------------------- */

  private initMap() {
    /*
     * Start with a world view.
     * Once markers are loaded, the map automatically
     * zooms to the user's concert locations.
     */
    this.map = L.map('concertMap', {
      scrollWheelZoom: false,
    }).setView([20, 0], 2);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(this.map);

    this.markersLayer = L.layerGroup().addTo(this.map);

    void this.updateMapMarkers();

    setTimeout(() => {
      this.map?.invalidateSize();
    }, 0);
  }

  /*
   * Get coordinates automatically from
   * OpenStreetMap Nominatim.
   *
   * Example:
   *
   * Stockholm + Sweden
   * London + United Kingdom
   * Tokyo + Japan
   */
  private async getCoordinates(city: string, country: string): Promise<[number, number] | null> {
    const cleanCity = city.trim();

    const cleanCountry = country.trim();

    if (!cleanCity) {
      return null;
    }

    const location = cleanCountry ? `${cleanCity}, ${cleanCountry}` : cleanCity;

    const cacheKey = location.toLowerCase();

    /*
     * Avoid requesting the same place again
     * during the current session.
     */
    const cached = this.coordinateCache.get(cacheKey);

    if (cached) {
      return cached;
    }

    try {
      const params = new URLSearchParams({
        city: cleanCity,
        format: 'json',
        limit: '1',
      });

      if (cleanCountry) {
        params.set('country', cleanCountry);
      }

      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?${params.toString()}`,
      );

      if (!response.ok) {
        console.warn(`Could not geocode ${location}: ${response.status}`);

        return null;
      }

      const results: {
        lat: string;
        lon: string;
        display_name: string;
      }[] = await response.json();

      if (!results.length) {
        console.warn(`No coordinates found for ${location}`);

        return null;
      }

      const latitude = Number(results[0].lat);

      const longitude = Number(results[0].lon);

      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        console.warn(`Invalid coordinates returned for ${location}`);

        return null;
      }

      const coordinates: [number, number] = [latitude, longitude];

      this.coordinateCache.set(cacheKey, coordinates);

      return coordinates;
    } catch (error) {
      console.error(`Could not geocode ${location}`, error);

      return null;
    }
  }

  /*
   * Group concerts by city + country.
   *
   * This is important worldwide because:
   *
   * London, UK
   * London, Canada
   *
   * must be treated as different locations.
   */
  private getMapLocations() {
    const locations = new Map<
      string,
      {
        city: string;
        country: string;
        count: number;
      }
    >();

    for (const band of this.attendedBands()) {
      const city = band.city?.trim();

      if (!city) {
        continue;
      }

      /*
       * Temporary legacy fallback:
       *
       * Existing records were created before
       * the country field existed.
       *
       * Therefore missing country = Sweden.
       */
      const country = band.country?.trim() || 'Sweden';

      const key = `${city.toLowerCase()}|${country.toLowerCase()}`;

      const existing = locations.get(key);

      if (existing) {
        existing.count++;
      } else {
        locations.set(key, {
          city,
          country,
          count: 1,
        });
      }
    }

    return Array.from(locations.values());
  }

  private async updateMapMarkers() {
    if (!this.map || !this.markersLayer) {
      return;
    }

    this.markersLayer.clearLayers();

    const locations = this.getMapLocations();

    const bounds: L.LatLngExpression[] = [];

    for (const location of locations) {
      const coordinates = await this.getCoordinates(location.city, location.country);

      if (!coordinates) {
        continue;
      }

      bounds.push(coordinates);

      L.circleMarker(coordinates, {
        radius: Math.max(8, Math.min(location.count * 1.2, 34)),

        fillColor: '#c13383',
        color: '#bbe1fa',
        fillOpacity: 0.75,
        weight: 2,
      })
        .bindPopup(
          `
          <strong>${location.city}</strong><br>
          ${location.country}<br>
          ${location.count}
          ${location.count === 1 ? 'concert' : 'concerts'}
        `,
        )

        .addTo(this.markersLayer);
    }

    /*
     * Automatically position the map.
     */
    if (bounds.length === 1) {
      this.map.setView(bounds[0], 7);
    } else if (bounds.length > 1) {
      this.map.fitBounds(L.latLngBounds(bounds), {
        padding: [40, 40],
        maxZoom: 7,
      });
    } else {
      /*
       * No concerts / no valid locations.
       */
      this.map.setView([20, 0], 2);
    }
  }

  /* --------------------------------
     COUNT HELPERS
  -------------------------------- */

  private countBy(key: 'city' | 'venue') {
    const map = new Map<string, number>();

    for (const band of this.attendedBands()) {
      const value = band[key].trim();

      if (!value) {
        continue;
      }

      /*
       * Count values case-insensitively while
       * keeping the original spelling for display.
       */
      const normalized = value.toLowerCase();

      const existingKey = Array.from(map.keys()).find(
        (existing) => existing.toLowerCase() === normalized,
      );

      if (existingKey) {
        map.set(existingKey, (map.get(existingKey) ?? 0) + 1);
      } else {
        map.set(value, 1);
      }
    }

    return Array.from(map.entries())
      .map(([label, count]) => ({
        label,
        count,
      }))

      .sort((a, b) => b.count - a.count);
  }

  private countArray(values: string[]) {
    const map = new Map<
      string,
      {
        label: string;
        count: number;
      }
    >();

    for (const rawValue of values) {
      const value = rawValue.trim();

      if (!value) {
        continue;
      }

      const normalizedValue = value.toLowerCase();

      const existing = map.get(normalizedValue);

      if (existing) {
        existing.count++;
      } else {
        map.set(normalizedValue, {
          label: value,
          count: 1,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }
}

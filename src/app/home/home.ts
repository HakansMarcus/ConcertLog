import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';

import { BandService } from '../../band.service';
import { Searchbar } from '../searchbar/searchbar';
import { AddBand } from '../add-band/add-band';
import { Card } from '../card/card';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [Searchbar, MatIcon, Card],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  private bandService = inject(BandService);
  private dialog = inject(MatDialog);

  sortDirection = signal<'desc' | 'asc'>('desc');
  viewMode = signal<'list' | 'grid'>('list');
  searchTerm = signal('');

  bands = toSignal(this.bandService.getBands(), {
    initialValue: [],
  });

  protected openModal() {
    this.dialog.open(AddBand, {
      width: '420px',
      enterAnimationDuration: '150ms',
      exitAnimationDuration: '150ms',
    });
  }

  filteredBands = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();

    let result = this.bands().filter((band) => {
      const isAttended = band.status === 'attended' || !band.status;

      if (!isAttended) {
        return false;
      }

      if (!term) {
        return true;
      }

      const headliner = band.headliner.toLowerCase();

      const tourName = (band.tourName ?? '').toLowerCase();

      const venue = band.venue.toLowerCase();

      const city = band.city.toLowerCase();

      const supportMatch =
        band.supportArtists?.some((artist) => artist.toLowerCase().includes(term)) ?? false;

      return (
        headliner.includes(term) ||
        supportMatch ||
        tourName.includes(term) ||
        venue.includes(term) ||
        city.includes(term)
      );
    });

    result = [...result].sort((a, b) =>
      this.sortDirection() === 'desc' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date),
    );

    return result;
  });

  totalConcerts = computed(
    () => this.bands().filter((band) => band.status === 'attended' || !band.status).length,
  );

  updateSearch(term: string) {
    this.searchTerm.set(term);
  }

  sortBandsByDate() {
    this.sortDirection.update((direction) => (direction === 'desc' ? 'asc' : 'desc'));
  }

  setGridView() {
    this.viewMode.set('grid');
  }

  setListView() {
    this.viewMode.set('list');
  }
}

import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';

import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';

import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';

import { BandService } from '../../band.service';
import { Band } from '../band.model';

@Component({
  selector: 'app-add-band',
  standalone: true,
  providers: [provideNativeDateAdapter()],
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatDatepickerModule,
    MatNativeDateModule,
  ],
  templateUrl: 'add-band.html',
  styleUrl: 'add-band.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddBand {
  mode = signal<'add' | 'edit'>('add');

  private bandService = inject(BandService);
  private snackBar = inject(MatSnackBar);

  private dialogRef = inject(MatDialogRef<AddBand>, {
    optional: true,
  });

  private data = inject(MAT_DIALOG_DATA, {
    optional: true,
  });

  protected signUpForm = new FormGroup({
    headliner: new FormControl('', {
      nonNullable: true,
      validators: Validators.required,
    }),

    supportArtists: new FormArray<FormControl<string>>([]),

    tourName: new FormControl('', {
      nonNullable: true,
    }),

    festival: new FormControl('', {
      nonNullable: true,
    }),

    city: new FormControl('', {
      nonNullable: true,
      validators: Validators.required,
    }),
    country: new FormControl('Sweden', {
      nonNullable: true,
      validators: Validators.required,
    }),

    date: new FormControl<Date | null>(null, {
      validators: Validators.required,
    }),

    venue: new FormControl('', {
      nonNullable: true,
    }),
  });

  constructor() {
    if (this.data?.mode) {
      this.mode.set(this.data.mode);
    }

    if (this.data?.band) {
      const band: Band = this.data.band;

      this.signUpForm.patchValue({
        headliner: band.headliner,
        tourName: band.tourName ?? '',
        festival: band.festival ?? '',
        city: band.city,
        country: band.country ?? 'Sweden',
        venue: band.venue,
        date: new Date(band.date),
      });

      band.supportArtists?.forEach((artist) => {
        this.supportArtists.push(
          new FormControl(artist, {
            nonNullable: true,
          }),
        );
      });
    }
  }

  get supportArtists(): FormArray<FormControl<string>> {
    return this.signUpForm.controls.supportArtists;
  }

  addSupportArtist() {
    this.supportArtists.push(
      new FormControl('', {
        nonNullable: true,
      }),
    );
  }

  removeSupportArtist(index: number) {
    this.supportArtists.removeAt(index);
  }

  closeModal() {
    this.dialogRef?.close();
  }

  async save() {
    if (!this.signUpForm.valid) {
      return;
    }

    const form = this.signUpForm.getRawValue();

    const formattedDate = form.date
      ? form.date.getFullYear() +
        '-' +
        String(form.date.getMonth() + 1).padStart(2, '0') +
        '-' +
        String(form.date.getDate()).padStart(2, '0')
      : '';

    const supportArtists = form.supportArtists
      .map((artist) => artist.trim())
      .filter((artist) => artist.length > 0);

    // EDIT
    if (this.mode() === 'edit' && this.data?.band) {
      const updatedBand: Band = {
        ...this.data.band,

        headliner: form.headliner.trim(),
        supportArtists,
        tourName: form.tourName.trim(),
        festival: form.festival.trim(),

        city: form.city.trim(),
        country: form.country.trim(),
        date: formattedDate,
        venue: form.venue.trim(),

        status: this.data.band.status ?? 'attended',
      };

      await this.bandService.updateRecord(updatedBand);

      this.snackBar.open('Concert updated successfully!', 'Close', {
        duration: 3000,
        horizontalPosition: 'center',
        verticalPosition: 'bottom',
      });
    }

    // ADD
    else {
      const newBand: Omit<Band, 'id'> = {
        headliner: form.headliner.trim(),
        supportArtists,
        tourName: form.tourName.trim(),
        festival: form.festival.trim(),

        city: form.city.trim(),
        country: form.country.trim(),
        date: formattedDate,
        venue: form.venue.trim(),

        status: this.data?.status ?? 'attended',
      };

      await this.bandService.addBand(newBand);

      this.snackBar.open('Concert added successfully!', 'Close', {
        duration: 3000,
        horizontalPosition: 'center',
        verticalPosition: 'bottom',
      });
    }

    this.dialogRef?.close();
  }
}

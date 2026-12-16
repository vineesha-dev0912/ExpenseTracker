import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dashboard {
  protected readonly email = inject(AuthService).email;

  /** Sections that arrive in the next phases; shown so the shell does not look empty. */
  protected readonly upcoming = [
    { title: 'Expenses', text: 'Add, edit and search your spending.' },
    { title: 'Budgets', text: 'Set monthly limits and see how much is left.' },
    { title: 'Reports', text: 'Charts of where your money goes.' },
  ];
}

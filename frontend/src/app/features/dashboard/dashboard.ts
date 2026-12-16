import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dashboard {
  protected readonly email = inject(AuthService).email;

  /** `link` set = the page exists; otherwise it arrives in a later phase. */
  protected readonly sections = [
    { title: 'Expenses', text: 'Add, edit and search your spending.', link: '/expenses' },
    { title: 'Categories', text: 'Group your spending your own way.', link: '/categories' },
    { title: 'Budgets', text: 'Set monthly limits and see how much is left.', link: '/budgets' },
    { title: 'Reports', text: 'Charts of where your money goes.', link: null },
  ];
}

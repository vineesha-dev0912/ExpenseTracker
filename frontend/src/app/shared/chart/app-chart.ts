import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, effect, inject, input, untracked, viewChild } from '@angular/core';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  ChartConfiguration,
  DoughnutController,
  LinearScale,
  Tooltip,
} from 'chart.js';

// Register only what the dashboard uses, so the chart bundle stays small.
Chart.register(ArcElement, BarElement, DoughnutController, BarController, CategoryScale, LinearScale, Tooltip);

/**
 * A Chart.js chart in a canvas. Give it a new config object whenever the data changes and it redraws.
 * The canvas is a picture, so `label` describes it for screen readers; pages also show the same
 * numbers as text next to the chart.
 */
@Component({
  selector: 'app-chart',
  template: '<canvas #canvas role="img" [attr.aria-label]="label()"></canvas>',
  styles: ':host { display: block; position: relative; width: 100%; height: 100%; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppChart {
  readonly config = input.required<ChartConfiguration>();
  readonly label = input('');

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart: Chart | undefined;

  constructor() {
    effect(() => {
      const config = this.config();
      const canvas = this.canvas().nativeElement;
      untracked(() => {
        this.chart?.destroy();
        this.chart = new Chart(canvas, config);
      });
    });
    inject(DestroyRef).onDestroy(() => this.chart?.destroy());
  }
}

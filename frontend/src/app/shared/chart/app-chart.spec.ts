import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ChartConfiguration } from 'chart.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppChart } from './app-chart';

const mocks = vi.hoisted(() => ({ charts: [] as { canvas: unknown; config: unknown; destroyed: boolean }[] }));

vi.mock('chart.js', () => {
  class Chart {
    static register = vi.fn();
    destroyed = false;
    constructor(public canvas: unknown, public config: unknown) {
      mocks.charts.push(this);
    }
    destroy() {
      this.destroyed = true;
    }
  }
  return { Chart, ArcElement: {}, BarElement: {}, DoughnutController: {}, BarController: {}, CategoryScale: {}, LinearScale: {}, Tooltip: {} };
});

const config = (n: number): ChartConfiguration => ({ type: 'bar', data: { labels: ['a'], datasets: [{ data: [n] }] } });

@Component({ imports: [AppChart], template: '<app-chart [config]="config()" [label]="label()" />' })
class Host {
  config = signal(config(1));
  label = signal('Spending by category: Food 100%');
}

describe('AppChart', () => {
  beforeEach(() => {
    mocks.charts.length = 0;
    TestBed.resetTestingModule();
  });

  it('draws the chart on its canvas and describes it for screen readers', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const canvas = (fixture.nativeElement as HTMLElement).querySelector('canvas')!;
    expect(mocks.charts).toHaveLength(1);
    expect(mocks.charts[0].canvas).toBe(canvas);
    expect(mocks.charts[0].config).toEqual(config(1));
    expect(canvas.getAttribute('role')).toBe('img');
    expect(canvas.getAttribute('aria-label')).toBe('Spending by category: Food 100%');
  });

  it('replaces the chart when the config changes, destroying the old one', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    fixture.componentInstance.config.set(config(2));
    await fixture.whenStable();

    expect(mocks.charts).toHaveLength(2);
    expect(mocks.charts[0].destroyed).toBe(true);
    expect(mocks.charts[1].destroyed).toBe(false);
    expect(mocks.charts[1].config).toEqual(config(2));
  });

  it('does not redraw when only the label changes', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    fixture.componentInstance.label.set('A different description');
    await fixture.whenStable();

    expect(mocks.charts).toHaveLength(1);
    expect((fixture.nativeElement as HTMLElement).querySelector('canvas')!.getAttribute('aria-label')).toBe('A different description');
  });

  it('destroys the chart when the page goes away', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    fixture.destroy();

    expect(mocks.charts[0].destroyed).toBe(true);
  });
});

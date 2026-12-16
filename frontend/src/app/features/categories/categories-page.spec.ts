import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Category } from '../../core/models/category.models';
import { CategoriesPage } from './categories-page';

const DEFAULTS: Category[] = [
  { id: 'd1', name: 'Food', isDefault: true },
  { id: 'd2', name: 'Bills', isDefault: true },
];
const PETS: Category = { id: 'c1', name: 'Pets', isDefault: false };
const GYM: Category = { id: 'c2', name: 'Gym', isDefault: false };

describe('CategoriesPage', () => {
  let fixture: ComponentFixture<CategoriesPage>;
  let http: HttpTestingController;

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const settle = () => fixture.whenStable();
  const button = (label: string) =>
    Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').trim().includes(label))!;
  const type = (selector: string, value: string) => {
    const input = el().querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };

  async function create(list: Category[] = [...DEFAULTS, PETS, GYM]) {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CategoriesPage);
    await settle();
    http.expectOne('/api/categories').flush(list);
    await settle();
  }

  beforeEach(() => TestBed.resetTestingModule());

  it('shows a loading message, then the lists', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CategoriesPage);
    await settle();
    expect(text()).toContain('Loading categories');

    http.expectOne('/api/categories').flush([...DEFAULTS, PETS]);
    await settle();

    expect(text()).not.toContain('Loading categories');
    expect(el().querySelectorAll('.chip').length).toBe(2);
    expect(el().querySelectorAll('.row').length).toBe(1);
  });

  it('gives default categories no rename or delete button', async () => {
    await create();

    expect(button('Rename Food')).toBeUndefined();
    expect(button('Delete Food')).toBeUndefined();
    expect(button('Rename Pets')).toBeDefined();
    expect(text()).toContain('cannot be renamed or deleted');
  });

  it('shows an empty message when the user has no categories of their own', async () => {
    await create(DEFAULTS);
    expect(text()).toContain('You have not added any categories yet.');
  });

  it('shows an error with a retry button when loading fails', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CategoriesPage);
    await settle();
    http.expectOne('/api/categories').flush(null, { status: 0, statusText: 'Unknown' });
    await settle();
    expect(el().querySelector('[role=alert]')!.textContent).toContain('Cannot reach the server');

    button('Try again').click();
    http.expectOne('/api/categories').flush(DEFAULTS);
    await settle();
    expect(el().querySelector('[role=alert]')).toBeNull();
    expect(el().querySelectorAll('.chip').length).toBe(2);
  });

  it('adds a category (trimmed) and keeps the list sorted', async () => {
    await create();
    type('#new-category', '  Books  ');
    el().querySelector('form')!.dispatchEvent(new Event('submit'));

    const req = http.expectOne('/api/categories');
    expect(req.request.body).toEqual({ name: 'Books' });
    req.flush({ id: 'c3', name: 'Books', isDefault: false });
    await settle();

    const names = Array.from(el().querySelectorAll('.row .name')).map((n) => n.textContent);
    expect(names).toEqual(['Books', 'Gym', 'Pets']);
    expect(el().querySelector<HTMLInputElement>('#new-category')!.value).toBe('');
  });

  it('does not call the API for an empty or blank name', async () => {
    await create();
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    type('#new-category', '   ');
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();

    http.expectNone('/api/categories');
    expect(text()).toContain('Enter a name');
  });

  it('shows the server message for a duplicate name and keeps what was typed', async () => {
    await create();
    type('#new-category', 'pets');
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    http.expectOne('/api/categories').flush({ title: 'A category with this name already exists.', status: 409 }, { status: 409, statusText: 'Conflict' });
    await settle();

    expect(el().querySelector('[role=alert]')!.textContent).toContain('already exists');
    expect(el().querySelector<HTMLInputElement>('#new-category')!.value).toBe('pets');
    expect(el().querySelectorAll('.row').length).toBe(2);
  });

  it('renames a category', async () => {
    await create();
    button('Rename Pets').click();
    await settle();
    expect(el().querySelector<HTMLInputElement>('#edit-c1')!.value).toBe('Pets');

    type('#edit-c1', 'Animals');
    el().querySelector<HTMLFormElement>('.row form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne('/api/categories/c1');
    expect([req.request.method, req.request.body]).toEqual(['PUT', { name: 'Animals' }]);
    req.flush({ id: 'c1', name: 'Animals', isDefault: false });
    await settle();

    expect(Array.from(el().querySelectorAll('.row .name')).map((n) => n.textContent)).toEqual(['Animals', 'Gym']);
    expect(el().querySelector('#edit-c1')).toBeNull();
  });

  it('can cancel a rename without calling the API', async () => {
    await create();
    button('Rename Pets').click();
    await settle();
    button('Cancel').click();
    await settle();

    http.expectNone('/api/categories/c1');
    expect(el().querySelector('#edit-c1')).toBeNull();
    expect(text()).toContain('Pets');
  });

  it('asks before deleting, then removes the row', async () => {
    await create();
    button('Delete Pets').click();
    await settle();

    expect(text()).toContain('Delete “Pets”?');
    http.expectNone('/api/categories/c1'); // nothing is deleted until the user confirms

    button('Yes, delete').click();
    const req: TestRequest = http.expectOne('/api/categories/c1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle();

    expect(Array.from(el().querySelectorAll('.row .name')).map((n) => n.textContent)).toEqual(['Gym']);
  });

  it('can cancel a delete', async () => {
    await create();
    button('Delete Pets').click();
    await settle();
    button('Cancel').click();
    await settle();

    http.expectNone('/api/categories/c1');
    expect(el().querySelectorAll('.row').length).toBe(2);
  });

  it('keeps the category and shows the reason when it still has expenses', async () => {
    await create();
    button('Delete Pets').click();
    await settle();
    button('Yes, delete').click();
    http.expectOne('/api/categories/c1').flush(
      { title: 'This category has expenses. Move or delete them first.', status: 409 },
      { status: 409, statusText: 'Conflict' },
    );
    await settle();

    expect(el().querySelector('[role=alert]')!.textContent).toContain('has expenses');
    expect(el().querySelectorAll('.row').length).toBe(2);
    expect(text()).not.toContain('Delete “Pets”?');
  });
});

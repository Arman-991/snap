import assert from 'node:assert/strict';
import test from 'node:test';
import type { DepartmentId } from '../types/grocery';
import {
  DEFAULT_DEPARTMENTS_META,
  DEPARTMENT_IDS,
  computeOrbitNodePosition,
  filterByDepartment,
  getDepartmentFallbackSvgDataUri,
  getDepartmentLabel,
  mergeDepartmentConfigs,
  parseInitialDepartmentFromUrl,
  resolveDepartmentId,
} from './departmentsLogic';

test('DEPARTMENT_IDS lists all 6 departments clockwise starting at grocery (top)', () => {
  assert.deepEqual(DEPARTMENT_IDS, [
    'grocery',
    'clothes',
    'cosmetics',
    'home',
    'electronics',
    'food-restaurants',
  ]);
  assert.equal(DEFAULT_DEPARTMENTS_META.length, 6);
  assert.equal(DEFAULT_DEPARTMENTS_META[0].id, 'grocery');
  assert.equal(DEFAULT_DEPARTMENTS_META[0].isPrimary, true);
});

test('resolveDepartmentId defaults missing or unknown values to grocery (zero breaking changes)', () => {
  assert.equal(resolveDepartmentId(undefined), 'grocery');
  assert.equal(resolveDepartmentId(null), 'grocery');
  assert.equal(resolveDepartmentId(''), 'grocery');
  assert.equal(resolveDepartmentId('unknown-dept'), 'grocery');
  assert.equal(resolveDepartmentId('clothes'), 'clothes');
  assert.equal(resolveDepartmentId('  Food-Restaurants '), 'food-restaurants');
});

test('computeOrbitNodePosition places 6 nodes symmetrically around circle starting at top (-90 deg)', () => {
  const radius = 124;
  const top = computeOrbitNodePosition(0, radius);
  assert.equal(top.angleDeg, -90);
  assert.equal(top.x, 0);
  assert.equal(top.y, -124);

  const bottom = computeOrbitNodePosition(3, radius);
  assert.equal(bottom.angleDeg, 90);
  assert.equal(bottom.x, 0);
  assert.equal(bottom.y, 124);

  const topRight = computeOrbitNodePosition(1, radius);
  const topLeft = computeOrbitNodePosition(5, radius);
  assert.equal(topRight.x, -topLeft.x);
  assert.equal(topRight.y, topLeft.y);
});

test('mergeDepartmentConfigs applies Firestore overrides while defaulting all 6 to active', () => {
  const defaultImages: Record<DepartmentId, string> = {
    grocery: '/img/grocery.jpg',
    clothes: '/img/clothes.jpg',
    cosmetics: '/img/cosmetics.jpg',
    home: '/img/home.jpg',
    electronics: '/img/electronics.jpg',
    'food-restaurants': '/img/food.jpg',
  };

  const mergedDefault = mergeDepartmentConfigs(defaultImages, null);
  assert.equal(mergedDefault.length, 6);
  assert.ok(mergedDefault.every((d) => d.isActive === true));
  assert.equal(mergedDefault[0].imageUrl, '/img/grocery.jpg');

  const mergedRemote = mergeDepartmentConfigs(defaultImages, {
    departments: {
      clothes: { imageUrl: 'https://cdn.example.com/clothes-v2.jpg', isActive: false },
    },
  });
  const clothes = mergedRemote.find((d) => d.id === 'clothes');
  assert.equal(clothes?.imageUrl, 'https://cdn.example.com/clothes-v2.jpg');
  assert.equal(clothes?.isActive, false);
  const grocery = mergedRemote.find((d) => d.id === 'grocery');
  assert.equal(grocery?.isActive, true);
});

test('filterByDepartment treats legacy items without departmentId as grocery', () => {
  const items = [
    { id: 'legacy-1' },
    { id: 'grocery-2', departmentId: 'grocery' as DepartmentId },
    { id: 'clothes-1', departmentId: 'clothes' as DepartmentId },
  ];

  const groceryItems = filterByDepartment(items, 'grocery');
  assert.deepEqual(
    groceryItems.map((i) => i.id),
    ['legacy-1', 'grocery-2']
  );

  const clothesItems = filterByDepartment(items, 'clothes');
  assert.deepEqual(
    clothesItems.map((i) => i.id),
    ['clothes-1']
  );
});

test('parseInitialDepartmentFromUrl opens Radial Hub by default and honors deep links', () => {
  assert.equal(parseInitialDepartmentFromUrl(''), null);
  assert.equal(parseInitialDepartmentFromUrl('?autostart=1'), null);
  assert.equal(parseInitialDepartmentFromUrl('?dept=clothes'), 'clothes');
  assert.equal(parseInitialDepartmentFromUrl('?dept=food-restaurants'), 'food-restaurants');
  assert.equal(parseInitialDepartmentFromUrl('?view=orders'), 'grocery');
  assert.equal(parseInitialDepartmentFromUrl('?view=categories'), 'grocery');
  assert.equal(parseInitialDepartmentFromUrl('?dept=invalid'), null);
});

test('getDepartmentLabel and fallback SVG URI return localized strings and valid data URIs', () => {
  const grocery = DEFAULT_DEPARTMENTS_META[0];
  assert.equal(getDepartmentLabel(grocery, 'ku'), 'سوپەرمارکێت');
  assert.equal(getDepartmentLabel(grocery, 'ar'), 'سوبرماركت');
  assert.equal(getDepartmentLabel(grocery, 'en'), 'Grocery');

  for (const id of DEPARTMENT_IDS) {
    const uri = getDepartmentFallbackSvgDataUri(id);
    assert.ok(uri.startsWith('data:image/svg+xml;utf8,'));
  }
});

import { SECTOR_KEYS } from '../data/sectorsKeys';

type MockFetchOptions = {
  method?: string;
  body?: string;
};

type AnyRecord = Record<string, any>;

function seededNumber(seed: string, min = 10, max = 5000) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const t = (h >>> 0) / 0xffffffff;
  return Math.floor(min + t * (max - min));
}

function lastNMonths(n: number) {
  const out: string[] = [];
  const d = new Date();
  d.setDate(1);
  for (let i = 0; i < n; i++) {
    const yr = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    out.push(`${yr}-${mo}`);
    d.setMonth(d.getMonth() - 1);
  }
  return out;
}

function sectorFromEndpoint(endpoint: string) {
  const cleaned = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return Object.values(SECTOR_KEYS).find((s) => s.api && cleaned.startsWith(s.api));
}

function buildDistrictsResponse() {
  const features = [
    {
      type: 'Feature',
      geometry: { type: 'MultiPolygon', coordinates: [] },
      properties: { Name: 'District 1', AreaId: 1, NAME_EN: 'District 1', NAME_AR: 'المنطقة 1' },
    },
    {
      type: 'Feature',
      geometry: { type: 'MultiPolygon', coordinates: [] },
      properties: { Name: 'District 2', AreaId: 2, NAME_EN: 'District 2', NAME_AR: 'المنطقة 2' },
    },
    {
      type: 'Feature',
      geometry: { type: 'MultiPolygon', coordinates: [] },
      properties: { Name: 'District 3', AreaId: 3, NAME_EN: 'District 3', NAME_AR: 'المنطقة 3' },
    },
  ];

  return { results: { features } };
}

async function buildDistrictsResponseFromPublicFile() {
  // `public/data/distric.json` is served at `/data/distric.json` by Vite.
  const res = await fetch('/data/distric.json', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to load /data/distric.json (${res.status})`);
  const geojson = (await res.json()) as { features?: any[] };
  const rawFeatures = Array.isArray(geojson.features) ? geojson.features : [];
  const features = rawFeatures.map((f, idx) => {
    const props = { ...(f?.properties ?? {}) };
    const areaId =
      typeof props.AreaId === 'number'
        ? props.AreaId
        : typeof props.FID === 'number'
          ? props.FID + 1
          : idx + 1;

    return {
      ...f,
      properties: {
        ...props,
        AreaId: areaId,
        NAME_EN: props.NAME_EN ?? props.Name ?? `District ${areaId}`,
        NAME_AR: props.NAME_AR ?? props.Name ?? `المنطقة ${areaId}`,
        Name: props.Name ?? props.NAME_EN ?? `District ${areaId}`,
      },
    };
  });
  return { results: { features } };
}

function buildDashboardTotals() {
  // DashRightPanel uses Object.entries(dashboardData) directly.
  return {
    range: 'mock',
    total_completed: seededNumber('dashboard_total_completed', 50, 500),
    total_in_progress: seededNumber('dashboard_total_in_progress', 20, 200),
    total_violations: seededNumber('dashboard_total_violations', 5, 80),
    total_inspections: seededNumber('dashboard_total_inspections', 100, 1200),
  };
}

async function buildDashboardTotalsFromPublicFile() {
  // `public/data/dashboardData.json` is served at `/data/dashboardData.json`
  const res = await fetch('/data/dashboardData.json', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to load /data/dashboardData.json (${res.status})`);
  const json = (await res.json()) as any;
  const all = json?.['All Sectors']?.['All Districts'];
  if (!all || typeof all !== 'object') throw new Error('dashboardData.json missing All Sectors/All Districts');

  const flat: Record<string, any> = { range: 'mock' };
  for (const [k, v] of Object.entries(all)) {
    if (v && typeof v === 'object' && 'value' in (v as any)) flat[k] = (v as any).value;
    else flat[k] = v;
  }
  return flat;
}

function buildSectorMetrics(endpoint: string) {
  const sector = sectorFromEndpoint(endpoint);
  const dates = lastNMonths(8); // enough for 3/6/12m toggles to look okay

  const metricsByDate: AnyRecord = {};
  const totals: AnyRecord = {};

  if (!sector) {
    // Unknown endpoint: still return a valid shape to avoid UI crashes.
    metricsByDate.total = {};
    return { metrics: metricsByDate, total: totals };
  }

  for (const date of dates) {
    metricsByDate[date] = {};
    for (const mk of sector.metricKeys) {
      const seed = `${sector.api}:${date}:${mk.key}`;

      if (mk.key === 'total_lands_by_type') {
        metricsByDate[date][mk.key] = [
          {
            name: 'Residential',
            children: [
              { name: 'Villa', value: seededNumber(`${seed}:villa`, 50, 500) },
              { name: 'Apartment', value: seededNumber(`${seed}:apt`, 50, 500) },
            ],
          },
          {
            name: 'Commercial',
            children: [
              { name: 'Shop', value: seededNumber(`${seed}:shop`, 20, 250) },
              { name: 'Office', value: seededNumber(`${seed}:office`, 20, 250) },
            ],
          },
        ];
        continue;
      }

      if (mk.key === 'vacant_vs_occupied_general') {
        const occupied = seededNumber(`${seed}:occ`, 100, 2000);
        const vacant = seededNumber(`${seed}:vac`, 50, 800);
        metricsByDate[date][mk.key] = { occupied, vacant };
        continue;
      }

      if (mk.key === 'vacant_vs_occupied_by_type') {
        metricsByDate[date][mk.key] = [
          {
            UnitTypename: 'Residential',
            label_en: 'Residential',
            label_ar: 'سكني',
            occupied: seededNumber(`${seed}:r_occ`, 50, 900),
            vacant: seededNumber(`${seed}:r_vac`, 10, 400),
          },
          {
            UnitTypename: 'Commercial',
            label_en: 'Commercial',
            label_ar: 'تجاري',
            occupied: seededNumber(`${seed}:c_occ`, 20, 700),
            vacant: seededNumber(`${seed}:c_vac`, 5, 300),
          },
        ];
        continue;
      }

      if (mk.visualType === 'happiness') {
        // Keys like eservice_survey_result / website_survey / employee_portal_survey
        metricsByDate[date][mk.key] = {
          happy: seededNumber(`${seed}:happy`, 60, 95),
          neutral: seededNumber(`${seed}:neutral`, 3, 25),
          unhappy: seededNumber(`${seed}:unhappy`, 1, 15),
          total_survey_count: seededNumber(`${seed}:count`, 100, 5000),
        };
        continue;
      }

      const wantsArray =
        mk.subDataArray === true ||
        mk.visualType === 'packedBubbleChart' ||
        mk.visualType === 'groupedBarChart2' ||
        mk.visualType === 'stackedBarChart' ||
        mk.visualType === 'divergingBarChart' ||
        mk.visualType === 'subLevel';

      if (wantsArray) {
        metricsByDate[date][mk.key] = [
          { id: 1, label_en: 'Type A', label_ar: 'النوع أ', value: seededNumber(`${seed}:a`, 5, 500) },
          { id: 2, label_en: 'Type B', label_ar: 'النوع ب', value: seededNumber(`${seed}:b`, 5, 500) },
          { id: 3, label_en: 'Type C', label_ar: 'النوع ج', value: seededNumber(`${seed}:c`, 5, 500) },
        ];
      } else if (mk.unitTypeChart === '%') {
        metricsByDate[date][mk.key] = seededNumber(seed, 5, 95);
      } else {
        metricsByDate[date][mk.key] = seededNumber(seed, 10, 5000);
      }
    }
  }

  // Build totals for each metric key from the most recent month.
  const mostRecent = dates[0];
  for (const mk of sector.metricKeys) {
    const v = metricsByDate[mostRecent]?.[mk.key];
    if (typeof v === 'number') totals[mk.key] = v;
    else if (typeof v === 'string') totals[mk.key] = Number(v) || 0;
    else if (Array.isArray(v)) totals[mk.key] = v.reduce((sum: number, item: any) => sum + (Number(item?.value) || 0), 0);
    else if (v && typeof v === 'object') {
      if ('occupied' in v || 'vacant' in v) totals[mk.key] = (Number(v.occupied) || 0) + (Number(v.vacant) || 0);
      else totals[mk.key] = Object.values(v).reduce((sum: number, vv: any) => sum + (typeof vv === 'number' ? vv : 0), 0);
    } else totals[mk.key] = 0;
  }

  metricsByDate.total = { ...totals };

  return { metrics: metricsByDate, total: totals };
}

export async function mockFetchData<T>(endpoint: string, options: MockFetchOptions = {}): Promise<T> {
  const normalized = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;

  if (normalized.startsWith('/districts/')) {
    try {
      return (await buildDistrictsResponseFromPublicFile()) as T;
    } catch {
      return buildDistrictsResponse() as T;
    }
  }
  if (normalized.startsWith('/dashboard/')) {
    try {
      return (await buildDashboardTotalsFromPublicFile()) as T;
    } catch {
      return buildDashboardTotals() as T;
    }
  }

  // Sector-specific endpoints (/real-estate/, /construction/, ...)
  if (sectorFromEndpoint(normalized)) return buildSectorMetrics(normalized) as T;

  // Auth endpoints (allow app to call them even in mock mode)
  if (normalized.startsWith('/token/')) {
    return { access: 'mock.access.token', refresh: 'mock.refresh.token' } as T;
  }

  // Safe fallback: return empty but well-shaped object.
  return {} as T;
}


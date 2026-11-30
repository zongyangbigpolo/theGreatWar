import { z } from 'zod';
import { parseHistDate } from './time';

export const I18nTextSchema = z.strictObject({
  zh: z.string().trim().min(1),
  en: z.string().trim().min(1),
});

export const IdSchema = z.string().regex(/^-?[a-z0-9]+(?:-[a-z0-9]+)*$/, 'ids are lowercase kebab-case');

export const HistDateSchema = z
  .string()
  .refine((v) => parseHistDate(v) !== null, 'expected [-]YYYY-MM-DD or [-]YYYY-MM-DDTHH:MM (no year 0)');

const Lon = z.number().min(-180).max(180);
const Lat = z.number().min(-90).max(90);

export const LonLatSchema = z.tuple([Lon, Lat]);
export const WaypointSchema = z.tuple([Lon, Lat, HistDateSchema]);

export const CameraSchema = z.strictObject({
  lon: Lon,
  lat: Lat,
  height: z.number().positive().describe('metres above the ellipsoid'),
  heading: z.number().min(-360).max(360).default(0),
  pitch: z.number().min(-90).max(0).default(-50),
});

/** Plain string for language-neutral values (page numbers), or a bilingual pair. */
export const MaybeI18nSchema = z.union([z.string().trim().min(1), I18nTextSchema]);

export const SourceRefSchema = z.strictObject({
  ref: IdSchema,
  loc: MaybeI18nSchema.optional(),
});

export const SideSchema = z.strictObject({
  id: IdSchema,
  name: I18nTextSchema,
  short: I18nTextSchema.optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export const CommanderSchema = z.strictObject({
  side: IdSchema,
  name: I18nTextSchema,
  role: I18nTextSchema.optional(),
});

export const ForceSchema = z.strictObject({
  side: IdSchema,
  name: I18nTextSchema,
  strength: I18nTextSchema.optional(),
  note: I18nTextSchema.optional(),
});

export const PlaceKindSchema = z.enum(['city', 'town', 'fort', 'hq', 'river', 'mountain', 'landmark']);

export const PlaceSchema = z.strictObject({
  id: IdSchema,
  name: I18nTextSchema,
  coord: LonLatSchema,
  kind: PlaceKindSchema.default('town'),
  rank: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(2),
  note: I18nTextSchema.optional(),
});

export const MovementKindSchema = z.enum(['attack', 'advance', 'retreat', 'reinforce', 'encircle']);

export const MovementSchema = z.strictObject({
  id: IdSchema,
  side: IdSchema,
  kind: MovementKindSchema.default('attack'),
  label: I18nTextSchema,
  path: z.array(WaypointSchema).min(2),
  widthKm: z.number().positive().max(200).optional(),
});

export const ZoneKeyframeSchema = z.strictObject({
  at: HistDateSchema,
  polygon: z.array(LonLatSchema).min(3),
});

export const ZoneSchema = z.strictObject({
  id: IdSchema,
  side: IdSchema,
  label: I18nTextSchema.optional(),
  keyframes: z.array(ZoneKeyframeSchema).min(1),
  until: HistDateSchema.optional(),
});

export const PhaseSchema = z.strictObject({
  at: HistDateSchema,
  title: I18nTextSchema,
  text: I18nTextSchema,
  camera: CameraSchema.optional(),
  sources: z.array(SourceRefSchema).optional(),
});

export const BattleSchema = z.strictObject({
  id: IdSchema,
  war: IdSchema.optional(),
  name: I18nTextSchema,
  summary: I18nTextSchema,
  location: I18nTextSchema,
  period: z.strictObject({ start: HistDateSchema, end: HistDateSchema }),
  precision: z.enum(['day', 'hour']).default('day'),
  camera: CameraSchema,
  sides: z.array(SideSchema).min(2),
  commanders: z.array(CommanderSchema).default([]),
  forces: z.array(ForceSchema).default([]),
  result: I18nTextSchema,
  casualties: z.array(z.strictObject({ side: IdSchema, text: I18nTextSchema })).default([]),
  places: z.array(PlaceSchema).default([]),
  movements: z.array(MovementSchema).default([]),
  zones: z.array(ZoneSchema).default([]),
  phases: z.array(PhaseSchema).min(1),
  sources: z.array(SourceRefSchema).min(1),
  note: I18nTextSchema.optional(),
});

export const WarSchema = z.strictObject({
  id: IdSchema,
  name: I18nTextSchema,
  summary: I18nTextSchema,
  period: z.strictObject({ start: HistDateSchema, end: HistDateSchema }),
  battles: z.array(IdSchema).min(1),
});

export const SourceSchema = z.strictObject({
  id: IdSchema,
  title: I18nTextSchema,
  author: I18nTextSchema.optional(),
  publisher: MaybeI18nSchema.optional(),
  year: z.number().int().optional(),
  url: z.url().optional(),
});

export const SourcesFileSchema = z.array(SourceSchema);

export type I18nTextInput = z.infer<typeof I18nTextSchema>;
export type Camera = z.infer<typeof CameraSchema>;
export type SourceRef = z.infer<typeof SourceRefSchema>;
export type Side = z.infer<typeof SideSchema>;
export type Commander = z.infer<typeof CommanderSchema>;
export type Force = z.infer<typeof ForceSchema>;
export type PlaceKind = z.infer<typeof PlaceKindSchema>;
export type Place = z.infer<typeof PlaceSchema>;
export type MovementKind = z.infer<typeof MovementKindSchema>;
export type Movement = z.infer<typeof MovementSchema>;
export type Zone = z.infer<typeof ZoneSchema>;
export type Phase = z.infer<typeof PhaseSchema>;
export type Battle = z.infer<typeof BattleSchema>;
export type War = z.infer<typeof WarSchema>;
export type Source = z.infer<typeof SourceSchema>;

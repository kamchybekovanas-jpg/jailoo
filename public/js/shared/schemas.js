// JSON Schemas shared by browser and server. Changing a rule here changes both.
export const SLUG = '^[a-z0-9]+(-[a-z0-9]+)*$';

export const enquirySchema = {
  $id: 'enquiry',
  type: 'object',
  required: ['type', 'name', 'email'],
  properties: {
    type: { type: 'string', enum: ['tour', 'experience', 'partner', 'general'] },
    name: { type: 'string', minLength: 2, maxLength: 120 },
    email: { type: 'string', format: 'email', maxLength: 200 },
    // International format: + country code, then digits, spaces, dashes or brackets.
    phone: { type: 'string', maxLength: 32, pattern: '^\\+[1-9][0-9 ()\\-]{6,28}$', patternName: 'phone' },
    tour: { type: 'string', maxLength: 80, pattern: SLUG },
    departure: { type: 'integer', minimum: 1 },
    interest: { type: 'string', maxLength: 80, pattern: SLUG },
    month: { type: 'string', pattern: '^20\\d\\d-(0[1-9]|1[0-2])$', patternName: 'month' },
    travellers: { type: 'integer', minimum: 1, maximum: 20 },
    single_rooms: { type: 'integer', minimum: 0, maximum: 20, maxField: 'travellers' },
    message: { type: 'string', maxLength: 2000 },
  },
  allOf: [{ if: { properties: { type: { enum: ['tour', 'experience'] } } }, then: { required: ['travellers'] } }],
};

export const quoteSchema = {
  $id: 'quote',
  type: 'object',
  required: ['tour', 'travellers'],
  properties: {
    tour: { type: 'string', maxLength: 80, pattern: SLUG },
    departure: { type: 'integer', minimum: 1 },
    month: { type: 'string', pattern: '^20\\d\\d-(0[1-9]|1[0-2])$', patternName: 'month' },
    travellers: { type: 'integer', minimum: 1, maximum: 20 },
    singles: { type: 'integer', minimum: 0, maximum: 20, maxField: 'travellers' },
    lang: { type: 'string', enum: ['en', 'ru', 'ky'] },
  },
};

export const registerSchema = {
  $id: 'register',
  type: 'object',
  required: ['name', 'email', 'password'],
  properties: {
    name: { type: 'string', minLength: 2, maxLength: 120 },
    email: { type: 'string', format: 'email', maxLength: 200 },
    phone: { type: 'string', maxLength: 32, pattern: '^\\+[1-9][0-9 ()\\-]{6,28}$', patternName: 'phone' },
    password: { type: 'string', minLength: 8, maxLength: 200 },
    language: { type: 'string', enum: ['en', 'ru', 'ky'] },
  },
};

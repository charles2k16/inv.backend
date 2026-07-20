import { GraphQLScalarType, Kind } from 'graphql';
import Decimal from 'decimal.js';

export const DateTimeScalar = new GraphQLScalarType({
  name: 'DateTime',
  description: 'ISO-8601 date-time string',
  serialize: (value) => (value instanceof Date ? value.toISOString() : new Date(value as string).toISOString()),
  parseValue: (value) => new Date(value as string),
  parseLiteral: (ast) => (ast.kind === Kind.STRING ? new Date(ast.value) : null),
});

// Money is NEVER Float (see Phase 4 ADR-013) — this scalar is transmitted
// as a string on the wire but round-trips through decimal.js server-side so
// arithmetic never touches IEEE-754 floating point. `.toString()` up front
// handles Prisma's own Decimal type transparently, since Prisma.Decimal is
// itself decimal.js-based but isn't literally the same class instance.
export const DecimalScalar = new GraphQLScalarType({
  name: 'Decimal',
  description: 'Fixed-point decimal, transmitted as a string — never a Float.',
  serialize: (value) => new Decimal((value as { toString(): string }).toString()).toFixed(2),
  parseValue: (value) => new Decimal(value as string | number),
  parseLiteral: (ast) => (ast.kind === Kind.STRING || ast.kind === Kind.INT ? new Decimal(ast.value) : null),
});

export const JSONScalar = new GraphQLScalarType({
  name: 'JSON',
  description: 'Arbitrary JSON value',
  serialize: (value) => value,
  parseValue: (value) => value,
  parseLiteral: function parseLiteral(ast: any): any {
    switch (ast.kind) {
      case Kind.STRING:
      case Kind.BOOLEAN:
        return ast.value;
      case Kind.INT:
      case Kind.FLOAT:
        return Number(ast.value);
      case Kind.OBJECT:
        return Object.fromEntries(ast.fields.map((f: any) => [f.name.value, parseLiteral(f.value)]));
      case Kind.LIST:
        return ast.values.map(parseLiteral);
      case Kind.NULL:
        return null;
      default:
        return null;
    }
  },
});

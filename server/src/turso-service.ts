// ============================================================
// turso-service.ts — A Feathers service over one Turso table.
//
// It answers find, get, create, patch and remove, so the hooks on
// users and user-details read the same. Every record has an _id and
// createdAt/updatedAt, all set here: the client never chooses an id
// or a date.
// ============================================================

import { BadRequest, Conflict, NotFound } from '@feathersjs/errors'
import { type InValue } from '@libsql/client'
import { randomUUID } from 'node:crypto'
import { turso } from './turso.js'

export type Row = Record<string, unknown>

export interface Table {
  // The table's name, and the CREATE TABLE statement that makes it.
  name: string
  sql: string
  // Every column, _id, createdAt and updatedAt included.
  fields: string[]
  // Columns held as JSON text and read back as arrays or objects.
  json?: string[]
  // What a new record holds where the request says nothing.
  defaults?: Row
  // Tidies what a request writes: trimming, lower-casing.
  normalise?: (data: Row) => Row
}

const STAMPS = ['createdAt', 'updatedAt']

export async function createTable(table: Table): Promise<void> {
  await turso().execute(table.sql)
}

export function tursoService(table: Table) {
  const json = new Set(table.json ?? [])
  const writable = table.fields.filter((field) => field !== '_id' && !STAMPS.includes(field))
  const normalise = table.normalise ?? ((data: Row) => data)

  const encode = (field: string, value: unknown): InValue => {
    if (value === undefined || value === null) return null
    return json.has(field) ? JSON.stringify(value) : (value as InValue)
  }

  const decode = (row: Row): Row => {
    const out: Row = {}
    for (const field of table.fields) {
      const value = row[field]
      out[field] = json.has(field) && typeof value === 'string' ? JSON.parse(value) : (value ?? null)
    }
    return out
  }

  const get = async (id: string): Promise<Row> => {
    const result = await turso().execute({ sql: `SELECT * FROM ${table.name} WHERE _id = ?`, args: [id] })
    if (result.rows.length === 0) throw new NotFound(`No ${table.name} record with id ${id}`)
    return decode(result.rows[0] as unknown as Row)
  }

  // A unique column (an email, a user's details row) refused by the database
  // is a conflict the caller can read, not a server error.
  const refuseDuplicate = (error: unknown): never => {
    if (error instanceof Error && /UNIQUE constraint failed/.test(error.message)) {
      throw new Conflict(`A ${table.name} record with that value already exists`)
    }
    throw error
  }

  return {
    async find(params: { query?: Row } = {}): Promise<Row[]> {
      const where: string[] = []
      const args: InValue[] = []
      let limit: number | undefined
      let skip = 0
      for (const [field, value] of Object.entries(params.query ?? {})) {
        if (field === '$limit' || field === '$skip') {
          if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
            throw new BadRequest(`${field} must be a whole number`)
          }
          if (field === '$limit') limit = value
          else skip = value
          continue
        }
        if (!table.fields.includes(field) || json.has(field)) {
          throw new BadRequest(`${table.name} cannot be searched by ${field}`)
        }
        if (typeof value !== 'string' && typeof value !== 'number') {
          throw new BadRequest(`${field} must be a single value to match`)
        }
        where.push(`${field} = ?`)
        args.push(value)
      }
      const filter = where.length > 0 ? ` WHERE ${where.join(' AND ')}` : ''
      const page = limit !== undefined || skip > 0 ? ` LIMIT ${limit ?? -1} OFFSET ${skip}` : ''
      const result = await turso().execute({
        sql: `SELECT * FROM ${table.name}${filter} ORDER BY createdAt${page}`,
        args,
      })
      return result.rows.map((row) => decode(row as unknown as Row))
    },

    get,

    async create(data: Row): Promise<Row> {
      const input = normalise(data)
      const now = new Date().toISOString()
      const id = randomUUID()
      const columns = ['_id', 'createdAt', 'updatedAt', ...writable]
      const args: InValue[] = [
        id,
        now,
        now,
        ...writable.map((field) => encode(field, field in input ? input[field] : (table.defaults?.[field] ?? null))),
      ]
      try {
        await turso().execute({
          sql: `INSERT INTO ${table.name} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
          args,
        })
      } catch (error) {
        refuseDuplicate(error)
      }
      return get(id)
    },

    async patch(id: string, data: Row): Promise<Row> {
      const input = normalise(data)
      await get(id)
      const sets: string[] = []
      const args: InValue[] = []
      for (const field of writable) {
        if (field in input) {
          sets.push(`${field} = ?`)
          args.push(encode(field, input[field]))
        }
      }
      sets.push('updatedAt = ?')
      args.push(new Date().toISOString(), id)
      try {
        await turso().execute({ sql: `UPDATE ${table.name} SET ${sets.join(', ')} WHERE _id = ?`, args })
      } catch (error) {
        refuseDuplicate(error)
      }
      return get(id)
    },

    async remove(id: string): Promise<Row> {
      const row = await get(id)
      await turso().execute({ sql: `DELETE FROM ${table.name} WHERE _id = ?`, args: [id] })
      return row
    },
  }
}

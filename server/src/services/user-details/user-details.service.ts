// ============================================================
// user-details.service.ts — Exposes the user_details table in Turso
// as a Feathers service. Same pattern as the users service.
//
// The client never calls this directly: the /users hooks keep this
// table in sync. It is still exposed as REST endpoints
// (GET/POST/PATCH/DELETE /user-details) but locked down to logged
// in users.
// ============================================================

import { authenticate } from '@feathersjs/authentication'
import { userDetailsTable } from './user-details.model.js'
import { tursoService } from '../../turso-service.js'
import type { Application } from '../../types.js'

export const userDetails = (app: Application): void => {
  // Create the service and mount it at /user-details.
  app.use('user-details', tursoService(userDetailsTable) as any)

  // Only logged-in users may read or change user details.
  // (Internal calls from the /users hooks skip this — no "provider".)
  app.service('user-details').hooks({
    before: {
      all: [authenticate('jwt')],
    },
  })
}

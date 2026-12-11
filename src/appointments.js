// Business logic: register, list, call, status, delete.
// All persistence goes through @keshavsoft/kschema (see src/db.js + schemas/).
//
// kschema calls are synchronous, so each method below runs to completion
// without interleaving with another request (no lost updates / duplicate numbers).
const STATUSES = ["Waiting", "Called", "Completed"];

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// kschema stores the primary key as "pk"; the API exposes it as "id".
const toApi = ({ pk, ...rest }) => ({ id: pk, ...rest });

// kschema reports schema-validation failures as plain Errors -> turn them into HTTP 400.
function validated(fn) {
  try {
    return fn();
  } catch (err) {
    throw new HttpError(400, err.message.replace(/^Insert failed \[\w+\]: /, ""));
  }
}

function createAppointmentService(dbPromise) {
  const getMeta = (db) => db.meta.query.findByPk(1);

  const findOrFail = (db, id) => {
    const row = db.appointments.query.findByPk(id);
    if (!row) throw new HttpError(404, "Appointment not found");
    return row;
  };

  return {
    async list() {
      const db = await dbPromise;
      return db.appointments.query.findAll().map(toApi);
    },

    async getCurrent() {
      const db = await dbPromise;
      const { currentId } = getMeta(db);
      if (currentId == null) return null;
      const row = db.appointments.query.findByPk(currentId);
      return row ? toApi(row) : null;
    },

    async register({ name, mobile }) {
      const db = await dbPromise;
      const meta = getMeta(db);
      const pk = meta.lastNumber + 1; // counter never goes backwards, even after deletes

      const row = validated(() =>
        db.appointments.mutate.insertWithChecks({
          pk,
          number: "A-" + String(pk).padStart(3, "0"),
          name: String(name ?? "").trim(),
          mobile: String(mobile ?? "").trim(),
          status: "Waiting",
          createdAt: new Date().toISOString(),
          calledAt: null,
        })
      );
      db.meta.mutate.updateWithChecks(1, { ...meta, lastNumber: pk });
      return toApi(row);
    },

    async callAppointment(id) {
      const db = await dbPromise;
      const appt = findOrFail(db, id);
      if (appt.status === "Completed") throw new HttpError(409, "Already completed");

      // calling the next patient means the previous one is done
      for (const other of db.appointments.query.filterByColumns({ status: "Called" })) {
        if (other.pk !== id) {
          db.appointments.mutate.updateWithChecks(other.pk, { ...other, status: "Completed" });
        }
      }
      const updated = db.appointments.mutate.updateWithChecks(id, {
        ...appt,
        status: "Called",
        calledAt: new Date().toISOString(),
      });
      db.meta.mutate.updateWithChecks(1, { ...getMeta(db), currentId: id });
      return toApi(updated);
    },

    async setStatus(id, status) {
      if (!STATUSES.includes(status)) {
        throw new HttpError(400, "Status must be one of " + STATUSES.join(", "));
      }
      const db = await dbPromise;
      const appt = findOrFail(db, id);
      const changes = { ...appt, status };
      if (status === "Called") changes.calledAt = new Date().toISOString();

      const updated = validated(() => db.appointments.mutate.updateWithChecks(id, changes));
      if (status === "Called") db.meta.mutate.updateWithChecks(1, { ...getMeta(db), currentId: id });
      return toApi(updated);
    },

    async remove(id) {
      const db = await dbPromise;
      findOrFail(db, id);
      const deleted = db.appointments.mutate.deleteWithChecks(id);
      const meta = getMeta(db);
      if (meta.currentId === id) db.meta.mutate.updateWithChecks(1, { ...meta, currentId: null });
      return toApi(deleted);
    },
  };
}

module.exports = { createAppointmentService, HttpError, STATUSES };

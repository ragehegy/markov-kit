// Read and write Max for Live .amxd files without opening Max.
//
// Layout (all lengths include their own 8-byte tag+length header unless noted):
//   "ampf" u32le | "mmmm" | "meta" u32le len, data | "ptch" u32le len, payload
// Frozen payload ("mx@c" container, big-endian):
//   "mx@c" u32 headerSize(16) u32 0 u32 directoryOffset
//   file data, back to back, at the offsets listed in the directory
//   "dlst" u32 len { "dire" u32 len { tag u32 len data }* }*
// Unfrozen payload: the patcher JSON itself.

const PTCH_OFFSET = 24;

function tag(buf, at) {
  return buf.toString('latin1', at, at + 4);
}

function parseFields(buf, start, end) {
  const fields = [];
  for (let at = start; at < end; ) {
    const len = buf.readUInt32BE(at + 4);
    fields.push({ tag: tag(buf, at), data: buf.subarray(at + 8, at + len) });
    at += len;
  }
  return fields;
}

function field(entry, name) {
  const f = entry.fields.find((x) => x.tag === name);
  if (!f) throw new Error(`amxd: directory entry has no ${name} field`);
  return f.data;
}

function cString(data) {
  const end = data.indexOf(0);
  return data.toString('latin1', 0, end < 0 ? data.length : end);
}

/** Parse an .amxd buffer into { head, frozen, files[] } (files: { name, type, data, fields }). */
export function parseAmxd(buf) {
  if (tag(buf, 0) !== 'ampf' || tag(buf, PTCH_OFFSET) !== 'ptch') throw new Error('amxd: not a Max for Live device');
  const head = buf.subarray(0, PTCH_OFFSET);
  const payload = buf.subarray(PTCH_OFFSET + 8, PTCH_OFFSET + 8 + buf.readUInt32LE(PTCH_OFFSET + 4));
  if (tag(payload, 0) !== 'mx@c') {
    return { head, frozen: false, files: [{ name: null, type: 'JSON', data: payload, fields: [] }] };
  }
  const dirAt = payload.readUInt32BE(12);
  if (tag(payload, dirAt) !== 'dlst') throw new Error('amxd: missing file directory');
  const dirEnd = dirAt + payload.readUInt32BE(dirAt + 4);
  const files = [];
  for (let at = dirAt + 8; at < dirEnd; ) {
    const len = payload.readUInt32BE(at + 4);
    const entry = { fields: parseFields(payload, at + 8, at + len) };
    const offset = field(entry, 'of32').readUInt32BE(0);
    const size = field(entry, 'sz32').readUInt32BE(0);
    files.push({
      name: cString(field(entry, 'fnam')),
      type: field(entry, 'type').toString('latin1'),
      data: payload.subarray(offset, offset + size),
      fields: entry.fields,
    });
    at += len;
  }
  return { head, frozen: true, files };
}

function u32be(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(name, data) {
  return Buffer.concat([Buffer.from(name, 'latin1'), u32be(8 + data.length), data]);
}

/** Serialize the model back to an .amxd buffer. File data is laid out in order. */
export function serializeAmxd(model) {
  let payload;
  if (!model.frozen) {
    payload = model.files[0].data;
  } else {
    let offset = 16;
    const entries = model.files.map((file) => {
      const fields = file.fields.map((f) => {
        if (f.tag === 'of32') return chunk('of32', u32be(offset));
        if (f.tag === 'sz32') return chunk('sz32', u32be(file.data.length));
        return chunk(f.tag, f.data);
      });
      offset += file.data.length;
      return chunk('dire', Buffer.concat(fields));
    });
    const header = Buffer.concat([Buffer.from('mx@c', 'latin1'), u32be(16), u32be(0), u32be(offset)]);
    const dir = chunk('dlst', Buffer.concat(entries));
    payload = Buffer.concat([header, ...model.files.map((f) => f.data), dir]);
  }
  const len = Buffer.alloc(4);
  len.writeUInt32LE(payload.length);
  return Buffer.concat([model.head, Buffer.from('ptch', 'latin1'), len, payload]);
}

/** The patcher JSON file (the device itself). */
export function patcherFile(model) {
  const file = model.files.find((f) => f.type === 'JSON');
  if (!file) throw new Error('amxd: no patcher JSON');
  return file;
}

export function readPatcher(model) {
  const text = patcherFile(model).data.toString('utf8').replace(/\0+$/, '');
  return JSON.parse(text);
}

/** Returns a new model with the patcher JSON replaced (Max writes JSON + "\n\0"). */
export function withPatcher(model, patcher) {
  const data = Buffer.from(`${JSON.stringify(patcher, null, '\t')}\n\0`, 'utf8');
  return withFile(model, patcherFile(model).name, data);
}

/** Returns a new model without the embedded text files `isStale(name)` picks. */
export function withoutTextFiles(model, isStale) {
  return { ...model, files: model.files.filter((f) => f.type !== 'TEXT' || !isStale(f.name)) };
}

/** Returns a new model with one embedded file's bytes replaced (matched by name). */
export function withFile(model, name, data) {
  let found = false;
  const files = model.files.map((f) => {
    if (f.name !== name) return f;
    found = true;
    return { ...f, data };
  });
  if (!found) throw new Error(`amxd: no embedded file named ${name}`);
  return { ...model, files };
}

function paddedName(name) {
  const bytes = Buffer.from(`${name}\0`, 'latin1');
  const padded = Buffer.alloc(Math.ceil(bytes.length / 4) * 4);
  bytes.copy(padded);
  return padded;
}

/** Returns a new model with one embedded file renamed (directory name field included). */
export function withFileName(model, name, newName) {
  if (!model.files.some((f) => f.name === name)) throw new Error(`amxd: no embedded file named ${name}`);
  const files = model.files.map((f) =>
    f.name !== name
      ? f
      : { ...f, name: newName, fields: f.fields.map((x) => (x.tag === 'fnam' ? { tag: 'fnam', data: paddedName(newName) } : x)) },
  );
  return { ...model, files };
}

/**
 * Returns a new model with a text file embedded (added at the end, or replaced if a file of
 * that name exists). Directory fields copy an existing TEXT entry (markov.js).
 */
export function withTextFile(model, name, data) {
  if (model.files.some((f) => f.name === name)) return withFile(model, name, data);
  const template = model.files.find((f) => f.type === 'TEXT');
  if (!template) throw new Error('amxd: no TEXT file to copy directory fields from');
  const fields = template.fields.map((f) => (f.tag === 'fnam' ? { tag: 'fnam', data: paddedName(name) } : f));
  return { ...model, files: [...model.files, { name, type: 'TEXT', data, fields }] };
}


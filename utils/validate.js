const requiredRules = {
  name: (value) => {
    if (typeof value !== 'string' || value.trim() === '') {
      return 'Name must be a non-empty string';
    }
    return null;
  },
  price: (value) => {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      return 'Price must be a number >= 0';
    }
    return null;
  }
};

// Optional fields: may be omitted, but if present must be valid
const optionalRules = {
  cost: (value) => {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      return 'Cost must be a number >= 0';
    }
    return null;
  },
  stock: (value) => {
    if (!Number.isInteger(value) || value < 0) {
      return 'Stock must be an integer >= 0';
    }
    return null;
  },
  category: (value) => {
    if (typeof value !== 'string' || value.trim() === '') {
      return 'Category must be a non-empty string';
    }
    return null;
  }
};

const allRules = { ...requiredRules, ...optionalRules };

function findUnknownFields(fields) {
  const unknownFields = Object.keys(fields).filter((key) => !Object.hasOwn(allRules, key));
  return unknownFields.length > 0 ? `Fields are not allowed: ${unknownFields.join(',')}` : null;
}

// POST and PUT
function validateProduct(fields) {
  if (Object.keys(fields).length === 0)
    return 'Product must contain both name and price fields';

  const unknown = findUnknownFields(fields);
  if (unknown) return unknown;

  for (const key of Object.keys(requiredRules)) {
    if (!Object.hasOwn(fields, key)) {
      return `Product must have a ${key}`;
    }
  }

  for (const key of Object.keys(allRules)) {
    if (Object.hasOwn(fields, key)) {
      const err = allRules[key](fields[key]);
      if (err) return err;
    }
  }
  return null;
}

// PATCH
function validatePatch(fields) {
  if (Object.keys(fields).length === 0) {
    return 'PATCH request must include at least one field';
  }

  const unknown = findUnknownFields(fields);
  if (unknown) return unknown;

  for (const key of Object.keys(allRules)) {
    if (Object.hasOwn(fields, key)) {
      const err = allRules[key](fields[key]);
      if (err) return err;
    }
  }
  return null;
}

module.exports = { validateProduct, validatePatch };

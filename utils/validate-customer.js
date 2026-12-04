const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// POST /customers
function validateCustomer(fields) {
  const unknown = Object.keys(fields).filter((key) => key !== 'name' && key !== 'email');
  if (unknown.length > 0) return `Fields are not allowed: ${unknown.join(',')}`;

  if (typeof fields.name !== 'string' || fields.name.trim() === '') {
    return 'Name must be a non-empty string';
  }

  if (typeof fields.email !== 'string' || !EMAIL_RE.test(fields.email)) {
    return 'Email must be a valid email address';
  }

  return null;
}

module.exports = { validateCustomer };

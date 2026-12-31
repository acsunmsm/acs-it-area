export const bioLabId = '3c48dc7a-fa8e-46a8-8a48-d2c07a119d41';
export const foodTechId = '84a928bc-d9fd-4db8-84f9-28096dd87254';
const soldOut = new Set([bioLabId, foodTechId]);

export function isSoldOut(id) {
  return soldOut.has(id?.toLowerCase());
}

const externalForms = new Map([
  [bioLabId, 'https://docs.google.com/forms/d/e/1FAIpQLSex0kGw8JB77hua84dI-Jn8xlAuPlzFX_4YQa6yisYSOPK7aA/viewform?usp=dialog'],
  [foodTechId, 'https://docs.google.com/forms/d/e/1FAIpQLSfFa5JXUL4GMMTfkTqGcZUH_qJfWqlXb1GfiN_E7sFinsXmsA/viewform'],
  // Mini Congreso Estudiantil
  ['948a26d8-ea41-4649-836a-b68b8b5830df', 'https://docs.google.com/forms/d/e/1FAIpQLScMfd6vs8a2pmzprZUdB-ct5Vt4kYg1-HVbRKWtCivulum0SQ/viewform?usp=preview'],
]);

export function registrationHref(id, locale) {
  return externalForms.get(id) ?? ((locale ? '/' + locale : '') + '/events/' + id + '/register');
}

import { describe, expect, it } from 'vitest';
import { editDistance, searchProviders } from '../searchEngine';

describe('two-edit care search', () => {
  it.each([
    ['denxxst', 'dentist', 2],
    ['toothxx pain', 'tooth pain', 2],
    ['pregnacy scn', 'pregnancy scan', 2],
    ['toth pian', 'tooth pain', 2],
    ['pxxgnancy sxan', 'pregnancy scan', 3],
  ])('%s → %s', (query, target, distance) => {
    expect(editDistance(String(query), String(target))).toBe(distance);
  });

  it('requires an explicit scan offering or modality and matching department', () => {
    const records = [
      { id: 1, tags: ['Maternal Health'], equipment: ['Ultrasound'] },
      { id: 2, specialties: ['Obstetrics & Gynecology'], equipment: ['Ultrasound'] },
      { id: 3, tags: ['Obstetric ultrasound'] },
      { id: 4, specialties: ['Obstetrics'], equipment: ['Voluson 4D Obstetric Ultrasound'] },
    ];
    for (const q of ['pregnancy scan', 'pregnacy scn', 'obstetric ultrasound']) {
      expect(searchProviders(records, q, 'Abuja').results.map(r => r.id)).toEqual([3, 4]);
    }
  });

  it('ranks an exact provider above a similarly named provider', () => {
    const clinics = [{ practitioner_name: 'Bethel Dental Clinics' }, { practitioner_name: 'Bethel Dental Clinic' }];
    expect(searchProviders(clinics, 'Bethel Dental Clinic').results[0].practitioner_name)
      .toBe('Bethel Dental Clinic');
  });
});

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { SKILL_PROFICIENCY_META, SKILL_PROFICIENCY_OPTIONS } from '@/lib/technicians';
import type { SkillProficiency, TechnicianSkill } from '@/types/technician';

export interface AddSkillFormValues {
  skill_name: string;
  proficiency: SkillProficiency;
  certified: boolean;
  certification_issuer: string;
  certified_at: string;
  certification_expires_at: string;
}

interface AddSkillFormProps {
  initial?: TechnicianSkill;
  submitting: boolean;
  onSubmit: (values: AddSkillFormValues) => Promise<void> | void;
  onCancel: () => void;
}

function toFormValues(skill?: TechnicianSkill): AddSkillFormValues {
  return {
    skill_name: skill?.skill_name ?? '',
    proficiency: skill?.proficiency ?? 'novice',
    certified: Boolean(skill?.certification_issuer || skill?.certified_at),
    certification_issuer: skill?.certification_issuer ?? '',
    certified_at: skill?.certified_at ? skill.certified_at.slice(0, 10) : '',
    certification_expires_at: skill?.certification_expires_at ? skill.certification_expires_at.slice(0, 10) : '',
  };
}

export default function AddSkillForm({ initial, submitting, onSubmit, onCancel }: AddSkillFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AddSkillFormValues>({ defaultValues: toFormValues(initial) });
  const [certified, setCertified] = useState(toFormValues(initial).certified);

  const submit = handleSubmit((values) => onSubmit({ ...values, certified }));

  return (
    <form onSubmit={submit} noValidate className="space-y-4 rounded-lg border border-gray-200 bg-gray-50 p-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="skill_name" className="mb-1 block text-sm font-medium text-gray-700">
            Skill Name
          </label>
          {errors.skill_name && <p className="mb-1 text-sm text-red-600">{errors.skill_name.message}</p>}
          <input
            id="skill_name"
            type="text"
            disabled={Boolean(initial)}
            {...register('skill_name', { required: 'Skill name is required' })}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
          />
        </div>
        <div>
          <label htmlFor="proficiency" className="mb-1 block text-sm font-medium text-gray-700">
            Proficiency
          </label>
          <select
            id="proficiency"
            {...register('proficiency', { required: true })}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {SKILL_PROFICIENCY_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {SKILL_PROFICIENCY_META[option].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={certified} onChange={(event) => setCertified(event.target.checked)} className="rounded text-blue-600" />
        Certified
      </label>

      {certified && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="certification_issuer" className="mb-1 block text-sm font-medium text-gray-700">
              Issuer
            </label>
            <input
              id="certification_issuer"
              type="text"
              {...register('certification_issuer')}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label htmlFor="certified_at" className="mb-1 block text-sm font-medium text-gray-700">
              Date
            </label>
            <input
              id="certified_at"
              type="date"
              {...register('certified_at')}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label htmlFor="certification_expires_at" className="mb-1 block text-sm font-medium text-gray-700">
              Expiry
            </label>
            <input
              id="certification_expires_at"
              type="date"
              {...register('certification_expires_at')}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
      )}

      <div className="flex items-center justify-end gap-3">
        <button type="button" onClick={onCancel} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50">
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:bg-blue-300"
        >
          {submitting ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  );
}

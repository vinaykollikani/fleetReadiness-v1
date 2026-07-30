import Badge from '@/components/Badge';
import { SKILL_PROFICIENCY_META, expiryTextClass, daysUntil } from '@/lib/technicians';
import { formatDate } from '@/lib/defects';
import type { TechnicianSkill } from '@/types/technician';

interface SkillsTableProps {
  skills: TechnicianSkill[];
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (skill: TechnicianSkill) => void;
  onDelete: (skill: TechnicianSkill) => void;
}

export default function SkillsTable({ skills, canEdit, canDelete, onEdit, onDelete }: SkillsTableProps) {
  const showActions = canEdit || canDelete;
  if (skills.length === 0) {
    return <p className="text-sm text-gray-500">No skills recorded yet.</p>;
  }

  return (
    <table className="min-w-full divide-y divide-gray-200 text-sm">
      <thead>
        <tr className="text-left text-xs font-medium uppercase text-gray-500">
          <th className="py-2 pr-4">Skill</th>
          <th className="py-2 pr-4">Proficiency</th>
          <th className="py-2 pr-4">Certified</th>
          <th className="py-2 pr-4">Expiry</th>
          {showActions && <th className="py-2 pr-4">Actions</th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {skills.map((skill) => {
          const certified = Boolean(skill.certification_issuer || skill.certified_at);
          return (
            <tr key={skill.skill_name}>
              <td className="py-2 pr-4 font-medium text-gray-900">{skill.skill_name}</td>
              <td className="py-2 pr-4">
                <Badge className={SKILL_PROFICIENCY_META[skill.proficiency].badge}>{SKILL_PROFICIENCY_META[skill.proficiency].label}</Badge>
              </td>
              <td className="py-2 pr-4">{certified ? '✓' : '✗'}</td>
              <td className="py-2 pr-4">
                {skill.certification_expires_at ? (
                  <span className={expiryTextClass(skill.certification_expires_at)}>
                    {formatDate(skill.certification_expires_at)}
                    {daysUntil(skill.certification_expires_at) < 0 ? ' (expired)' : ''}
                  </span>
                ) : (
                  '—'
                )}
              </td>
              {showActions && (
                <td className="py-2 pr-4">
                  <div className="flex gap-3">
                    {canEdit && (
                      <button type="button" onClick={() => onEdit(skill)} className="text-blue-600 hover:text-blue-700">
                        Edit
                      </button>
                    )}
                    {canDelete && (
                      <button type="button" onClick={() => onDelete(skill)} className="text-red-600 hover:text-red-700">
                        Delete
                      </button>
                    )}
                  </div>
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

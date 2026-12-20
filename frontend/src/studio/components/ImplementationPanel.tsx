import React, { useMemo, useState } from 'react';
import { CheckSquare, Plus, Trash2 } from 'lucide-react';
import type { StudioEntity } from '../types';

export type ActionStatus =
  | 'Not started'
  | 'In progress'
  | 'Pending review'
  | 'Blocked'
  | 'Completed';

export interface ImplementationAction {
  id: string;
  entityName: string;
  jurisdiction: string;
  description: string;
  owner: string;
  dueDate: string;
  status: ActionStatus;
}

const STATUS_OPTIONS: ActionStatus[] = [
  'Not started',
  'In progress',
  'Pending review',
  'Blocked',
  'Completed',
];

const DEFAULT_ACTIONS = (entities: StudioEntity[]): ImplementationAction[] => {
  const dormant = entities.filter((e) => e.status === 'Dormant' || e.classification === 'Dormant');
  if (dormant.length === 0) return [];
  return dormant.map((e, i) => ({
    id: `act-init-${i}`,
    entityName: e.legalName,
    jurisdiction: e.jurisdiction,
    description: 'Confirm intercompany balances, tax clearance, and board approval before strike-off / liquidation.',
    owner: 'Group Tax / Company Secretary',
    dueDate: '2027-03-31',
    status: 'Not started' as ActionStatus,
  }));
};

interface ImplementationPanelProps {
  entities: StudioEntity[];
}

export const ImplementationPanel: React.FC<ImplementationPanelProps> = ({ entities }) => {
  const [actions, setActions] = useState<ImplementationAction[]>(() => DEFAULT_ACTIONS(entities));
  const [entityName, setEntityName] = useState(entities[0]?.legalName ?? '');
  const [description, setDescription] = useState('');
  const [owner, setOwner] = useState('');
  const [dueDate, setDueDate] = useState('2027-06-30');

  const counts = useMemo(
    () => ({
      total: actions.length,
      completed: actions.filter((a) => a.status === 'Completed').length,
      blocked: actions.filter((a) => a.status === 'Blocked').length,
    }),
    [actions]
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;
    const matched = entities.find((ent) => ent.legalName === entityName);
    setActions((prev) => [
      ...prev,
      {
        id: `act-${Date.now()}`,
        entityName: entityName || 'Group-wide',
        jurisdiction: matched?.jurisdiction ?? 'Multi',
        description: description.trim(),
        owner: owner.trim() || 'Unassigned',
        dueDate,
        status: 'Not started',
      },
    ]);
    setDescription('');
    setOwner('');
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Actions</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{counts.total}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Completed</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">{counts.completed}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Blocked</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-red-700">{counts.blocked}</div>
        </div>
      </div>

      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-4"
      >
        <select
          value={entityName}
          onChange={(e) => setEntityName(e.target.value)}
          className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
        >
          <option value="Group-wide">Group-wide</option>
          {entities.map((e) => (
            <option key={e.id} value={e.legalName}>{e.legalName}</option>
          ))}
        </select>
        <input
          required
          placeholder="Action description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="rounded border border-slate-300 px-2.5 py-1.5 text-xs sm:col-span-2"
        />
        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
        />
        <input
          placeholder="Responsible person / team"
          value={owner}
          onChange={(e) => setOwner(e.target.value)}
          className="rounded border border-slate-300 px-2.5 py-1.5 text-xs sm:col-span-3"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1 rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" /> Add Action
        </button>
      </form>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
          <CheckSquare className="h-4 w-4 text-slate-600" /> Implementation Action Plan
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="px-3 py-2">Entity</th>
              <th className="px-3 py-2">Jur.</th>
              <th className="px-3 py-2">Action Description</th>
              <th className="px-3 py-2">Owner</th>
              <th className="px-3 py-2">Due Date</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {actions.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-4 text-center text-slate-500">
                  No implementation actions yet. Add one above.
                </td>
              </tr>
            ) : (
              actions.map((a) => (
                <tr key={a.id}>
                  <td className="px-3 py-2 font-medium">{a.entityName}</td>
                  <td className="px-3 py-2">{a.jurisdiction}</td>
                  <td className="px-3 py-2 text-slate-700">{a.description}</td>
                  <td className="px-3 py-2">{a.owner}</td>
                  <td className="px-3 py-2 tabular-nums">{a.dueDate}</td>
                  <td className="px-3 py-2">
                    <select
                      value={a.status}
                      onChange={(e) =>
                        setActions((prev) =>
                          prev.map((x) =>
                            x.id === a.id ? { ...x, status: e.target.value as ActionStatus } : x
                          )
                        )
                      }
                      className="rounded border border-slate-300 px-1.5 py-0.5 text-[11px]"
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      onClick={() => setActions((prev) => prev.filter((x) => x.id !== a.id))}
                      className="text-red-600 hover:text-red-800"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

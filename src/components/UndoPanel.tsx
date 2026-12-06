import React from 'react';
import { ActionFeedback, UndoRecord, WarehouseSnapshot } from '../engine/types';
import { WarehouseEngine } from '../engine/warehouseEngine';

interface UndoPanelProps {
  snapshot: WarehouseSnapshot;
  engine: WarehouseEngine;
  onAction: (feedback: ActionFeedback) => void;
}

function describeRecord(rec: UndoRecord): { title: string; detail: string } {
  if (rec.type === 'QTY_UPDATE') {
    return {
      title: 'Manual Inventory Quantity Update',
      detail: `${rec.productId} on rack ${rec.rackId}: changed from ${rec.oldQty} to ${rec.newQty}`,
    };
  }
  if (rec.type === 'PATH_BLOCK') {
    return {
      title: 'Pathway Blocked',
      detail: `Corridor ${rec.pathA} <-> ${rec.pathB} (previous status: ${rec.oldPathStatus})`,
    };
  }
  return {
    title: 'Robot Maintenance Change',
    detail: `Robot ${rec.robotId} (previous status: ${rec.oldRobotStatus})`,
  };
}

export const UndoPanel: React.FC<UndoPanelProps> = ({
  snapshot,
  engine,
  onAction,
}) => {
  const topRecord = snapshot.undoHistory[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            LIFO Undo Stack ({snapshot.undoHistory.length})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Tracks reversible manual rack quantity updates, blocked pathways, and robot maintenance changes. Failed safety validations preserve the stack top.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!topRecord}
            onClick={() => onAction(engine.undoLast())}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Undo Most Recent
          </button>
          <button
            type="button"
            disabled={!topRecord}
            onClick={() => onAction(engine.discardTopUndo())}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Discard Top
          </button>
        </div>
      </div>

      {snapshot.undoHistory.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-1.5">
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            Undo history is empty
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Block a pathway, update a rack stock quantity, or toggle robot maintenance to push a reversible record onto the LIFO stack.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {snapshot.undoHistory.map((rec, idx) => {
              const info = describeRecord(rec);
              const isTop = idx === 0;
              return (
                <div
                  key={rec.id}
                  className={`p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3 ${
                    isTop ? 'bg-blue-50/60 dark:bg-blue-950/35' : ''
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                        {isTop ? 'TOP' : `#${idx + 1}`}
                      </span>
                      <span className="text-slate-400 dark:text-slate-600">·</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {info.title}
                      </span>
                      <span className="text-slate-400 dark:text-slate-600">·</span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {rec.timestamp}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-slate-700 dark:text-slate-300">
                      {info.detail}
                    </p>
                  </div>

                  {isTop && (
                    <span className="text-xs font-medium text-blue-700 dark:text-blue-400">
                      Next to undo
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

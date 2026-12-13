"use client";

import { useMemo } from "react";
import {
  ACTION_LABELS,
  ALL_PERMISSION_KEYS,
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
  PERMISSIONS,
} from "@/config/permissions";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface RolePermissionMatrixProps {
  selectedKeys: string[];
  onChange: (nextKeys: string[]) => void;
  disabled?: boolean;
}

export function RolePermissionMatrix({
  selectedKeys,
  onChange,
  disabled = false,
}: RolePermissionMatrixProps) {
  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);

  const permissionLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const perm of PERMISSIONS) {
      map.set(`${perm.module}:${perm.action}`, perm.key);
    }
    return map;
  }, []);

  const moduleKeysMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const mod of PERMISSION_MODULES) {
      const keys = PERMISSIONS.filter((p) => p.module === mod.module).map(
        (p) => p.key
      );
      map.set(mod.module, keys);
    }
    return map;
  }, []);

  const toggleSingle = (key: string, checked: boolean) => {
    const next = new Set(selectedKeys);
    if (checked) next.add(key);
    else next.delete(key);
    onChange(Array.from(next));
  };

  const toggleModuleAll = (moduleName: string, checked: boolean) => {
    const keys = moduleKeysMap.get(moduleName) ?? [];
    const next = new Set(selectedKeys);
    for (const key of keys) {
      if (checked) next.add(key);
      else next.delete(key);
    }
    onChange(Array.from(next));
  };

  const applyViewOnly = () => {
    const viewKeys = PERMISSIONS.filter(
      (p) => p.action === "view" && !p.key.startsWith("admin.")
    ).map((p) => p.key);
    onChange(viewKeys);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h4 className="text-sm font-semibold text-slate-900">
            Module × Action Permission Matrix
          </h4>
          <Badge variant="secondary">
            {selectedKeys.length} / {ALL_PERMISSION_KEYS.length} selected
          </Badge>
        </div>

        {!disabled && (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onChange([...ALL_PERMISSION_KEYS])}
            >
              Select All
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={applyViewOnly}
            >
              Read-Only Preset
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onChange([])}
            >
              Clear
            </Button>
          </div>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="py-2.5 px-3 font-semibold uppercase tracking-wider text-slate-500 min-w-[200px]">
                Module
              </th>
              <th className="py-2.5 px-2 text-center font-semibold uppercase tracking-wider text-slate-500">
                All
              </th>
              {PERMISSION_ACTIONS.map((action) => (
                <th
                  key={action}
                  className="py-2.5 px-2 text-center font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap"
                >
                  {ACTION_LABELS[action]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {PERMISSION_MODULES.map((mod) => {
              const modKeys = moduleKeysMap.get(mod.module) ?? [];
              const allChecked =
                modKeys.length > 0 && modKeys.every((k) => selectedSet.has(k));
              const isAdminMod = mod.category === "administration";

              return (
                <tr
                  key={mod.module}
                  className={
                    isAdminMod
                      ? "bg-amber-50/30 hover:bg-amber-50/60"
                      : "hover:bg-slate-50/70"
                  }
                >
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-900">
                        {mod.label}
                      </span>
                      {isAdminMod && (
                        <Badge variant="amber" className="text-[10px] py-0">
                          Admin
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 leading-snug">
                      {mod.description}
                    </p>
                  </td>
                  <td className="py-2.5 px-2 text-center">
                    <div className="flex justify-center">
                      <Checkbox
                        checked={allChecked}
                        disabled={disabled}
                        onCheckedChange={(checked) =>
                          toggleModuleAll(mod.module, Boolean(checked))
                        }
                        aria-label={`Select all permissions for ${mod.label}`}
                      />
                    </div>
                  </td>
                  {PERMISSION_ACTIONS.map((action) => {
                    const key = permissionLookup.get(`${mod.module}:${action}`);
                    if (!key) {
                      return (
                        <td
                          key={action}
                          className="py-2.5 px-2 text-center text-slate-300 select-none"
                        >
                          —
                        </td>
                      );
                    }
                    const checked = selectedSet.has(key);
                    return (
                      <td key={action} className="py-2.5 px-2 text-center">
                        <div className="flex justify-center">
                          <Checkbox
                            checked={checked}
                            disabled={disabled}
                            onCheckedChange={(c) =>
                              toggleSingle(key, Boolean(c))
                            }
                            aria-label={`${mod.label} ${action}`}
                          />
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

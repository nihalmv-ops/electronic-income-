import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Check, Edit3, Plus, Tag, X } from 'lucide-react';
import { ApiClientError } from '../../services/apiClient';
import { expenseService } from '../../services/expenseService';
import type { ExpenseCategoryItem } from '../../types/expense.types';

interface CategoryManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpdated: () => void;
}

export function CategoryManagerModal({
  isOpen,
  onClose,
  onUpdated,
}: CategoryManagerModalProps) {
  const [categories, setCategories] = useState<ExpenseCategoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function loadCategories() {
    setIsLoading(true);
    try {
      const items = await expenseService.listCategories(true);
      setCategories(items);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to load categories.'
      );
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    setEditingId(null);
    setNewName('');
    setNewDescription('');
    void loadCategories();
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  async function handleCreateCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    if (newName.trim().length < 2) {
      setErrorMessage('Category name must be at least 2 characters.');
      return;
    }

    setIsSubmitting(true);
    try {
      await expenseService.createCategory({
        name: newName.trim(),
        description: newDescription.trim() || undefined,
      });
      setNewName('');
      setNewDescription('');
      await loadCategories();
      onUpdated();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to create category.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSaveEdit(categoryId: string) {
    setErrorMessage(null);
    if (editName.trim().length < 2) {
      setErrorMessage('Category name must be at least 2 characters.');
      return;
    }

    setIsSubmitting(true);
    try {
      await expenseService.updateCategory(categoryId, {
        name: editName.trim(),
        description: editDescription.trim(),
      });
      setEditingId(null);
      await loadCategories();
      onUpdated();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to update category.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleToggleActive(cat: ExpenseCategoryItem) {
    setErrorMessage(null);
    try {
      await expenseService.updateCategory(cat._id, { isActive: !cat.isActive });
      await loadCategories();
      onUpdated();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to update category status.'
      );
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Tag className="h-5 w-5 text-yellow-400" />
            <div>
              <h2 className="text-base font-bold text-white">Manage Expense Categories</h2>
              <p className="text-xs text-zinc-400">
                Add custom categories or rename existing ones.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-yellow-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {errorMessage && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Add Custom Category */}
          <form
            onSubmit={handleCreateCategory}
            className="grid grid-cols-1 gap-3 rounded-xl border border-yellow-400/25 bg-yellow-400/5 p-4 sm:grid-cols-12"
          >
            <input
              type="text"
              placeholder="New category name (e.g. Safety Gear)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white placeholder-zinc-500 sm:col-span-5"
            />
            <input
              type="text"
              placeholder="Short description (optional)"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white placeholder-zinc-500 sm:col-span-5"
            />
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-yellow-400 px-3 py-2 text-xs font-bold text-zinc-950 hover:bg-yellow-300 disabled:opacity-60 sm:col-span-2"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>

          {/* Category List */}
          {isLoading ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-12 animate-pulse rounded-lg bg-zinc-800" />
              ))}
            </div>
          ) : (
            <div className="divide-y divide-zinc-800 rounded-xl border border-zinc-800 bg-zinc-950/60">
              {categories.map((cat) => (
                <div key={cat._id} className="p-3.5">
                  {editingId === cat._id ? (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white sm:col-span-4"
                      />
                      <input
                        type="text"
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        placeholder="Description"
                        className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white sm:col-span-6"
                      />
                      <div className="flex items-center justify-end gap-1.5 sm:col-span-2">
                        <button
                          type="button"
                          onClick={() => void handleSaveEdit(cat._id)}
                          disabled={isSubmitting}
                          className="rounded-lg bg-yellow-400 p-1.5 text-zinc-950 hover:bg-yellow-300"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg border border-zinc-700 p-1.5 text-zinc-400 hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-white">{cat.name}</span>
                          {cat.isDefault ? (
                            <span className="rounded-full border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
                              Default
                            </span>
                          ) : (
                            <span className="rounded-full border border-yellow-400/30 bg-yellow-400/10 px-2 py-0.5 text-[10px] font-semibold text-yellow-300">
                              Custom
                            </span>
                          )}
                          {!cat.isActive && (
                            <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                              Inactive
                            </span>
                          )}
                        </div>
                        {cat.description && (
                          <p className="mt-0.5 text-xs text-zinc-400">{cat.description}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(cat._id);
                            setEditName(cat.name);
                            setEditDescription(cat.description ?? '');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1 text-xs font-semibold text-zinc-300 hover:border-yellow-400/50 hover:text-yellow-400"
                        >
                          <Edit3 className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(cat)}
                          className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs font-semibold text-zinc-300 hover:bg-zinc-800"
                        >
                          {cat.isActive ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

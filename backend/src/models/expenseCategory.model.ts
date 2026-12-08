import mongoose, { HydratedDocument, Model, Schema, Types } from 'mongoose';

export interface IExpenseCategory {
  slug: string;
  name: string;
  description?: string;
  isDefault: boolean;
  isActive: boolean;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type ExpenseCategoryDocument = HydratedDocument<IExpenseCategory>;
export type ExpenseCategoryModel = Model<IExpenseCategory>;

export const DEFAULT_EXPENSE_CATEGORIES: Array<{
  slug: string;
  name: string;
  description: string;
}> = [
  {
    slug: 'electrical_materials',
    name: 'Electrical materials',
    description: 'Cables, switches, MCBs, distribution boxes, and electrical consumables',
  },
  {
    slug: 'petrol_and_transportation',
    name: 'Petrol and transportation',
    description: 'Fuel, site visit travel, delivery, and vehicle transport costs',
  },
  {
    slug: 'tools_and_equipment',
    name: 'Tools and equipment',
    description: 'Multimeters, drills, testers, ladders, and workshop gear',
  },
  {
    slug: 'shop_rent',
    name: 'Shop rent',
    description: 'Monthly workshop, office, or storage rent',
  },
  {
    slug: 'electricity_bills',
    name: 'Electricity bills',
    description: 'Utility power bills for shop and office premises',
  },
  {
    slug: 'maintenance',
    name: 'Maintenance',
    description: 'Tool servicing, vehicle upkeep, and shop repairs',
  },
  {
    slug: 'other_expenses',
    name: 'Other expenses',
    description: 'Miscellaneous business operating expenses',
  },
];

export function slugifyCategoryName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const expenseCategorySchema = new Schema<IExpenseCategory, ExpenseCategoryModel>(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: [80, 'Category slug cannot exceed 80 characters'],
    },
    name: {
      type: String,
      required: [true, 'Category name is required'],
      unique: true,
      trim: true,
      minlength: [2, 'Category name must be at least 2 characters'],
      maxlength: [80, 'Category name cannot exceed 80 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [300, 'Category description cannot exceed 300 characters'],
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    collection: 'expense_categories',
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const ExpenseCategoryModel = mongoose.model<IExpenseCategory, ExpenseCategoryModel>(
  'ExpenseCategory',
  expenseCategorySchema
);

export async function ensureDefaultExpenseCategories(): Promise<void> {
  const operations = DEFAULT_EXPENSE_CATEGORIES.map((cat) => ({
    updateOne: {
      filter: { slug: cat.slug },
      update: {
        $setOnInsert: {
          slug: cat.slug,
          name: cat.name,
          description: cat.description,
          isDefault: true,
          isActive: true,
        },
      },
      upsert: true,
    },
  }));

  await ExpenseCategoryModel.bulkWrite(operations, { ordered: false });
}

import { FieldType, TableSchema } from 'src/smartbox-tables/typings';
import { formatUserRole, userRoleSearchLabels } from 'src/utils/format-user-role';

const statusToText: {
  [key: string]: string;
} = {
  Aktywny: 'application.tables.statusActive',
  Zablokowany: 'application.tables.statusBlocked',
};

export const usersList: TableSchema = {
  countPerPage: 20,
  fields: [
    {
      name: 'application.tables.email',
      field: 'email',
      mobile: true,
      searchable: true,
      sortable: true,
      defaultSort: false,
      type: FieldType.Email,
    },
    {
      name: 'application.tables.registered',
      field: 'createdAt',
      mobile: true,
      searchable: true,
      sortable: true,
      defaultSort: true,
      type: FieldType.Date,
    },
    {
      name: 'application.tables.firstName',
      field: 'firstName',
      mobile: true,
      searchable: true,
      sortable: true,
      defaultSort: false,
      type: FieldType.Text,
    },
    {
      name: 'application.tables.lastName',
      field: 'lastName',
      mobile: true,
      searchable: true,
      sortable: true,
      defaultSort: false,
      type: FieldType.Text,
    },
    {
      name: 'application.tables.phone',
      field: 'phone',
      mobile: true,
      searchable: true,
      sortable: true,
      defaultSort: false,
      type: FieldType.Tel,
    },
    {
      name: 'application.tables.role',
      field: 'role',
      mobile: true,
      searchable: true,
      sortable: true,
      defaultSort: false,
      type: FieldType.Text,
      searchableValues: userRoleSearchLabels,
      customValue: (row: { role?: string }) => formatUserRole(row.role),
    },
    {
      name: 'application.tables.passwordSet',
      field: 'hasPasswordSet',
      mobile: true,
      searchable: false,
      sortable: false,
      defaultSort: false,
      type: FieldType.Boolean,
    },
    {
      name: 'application.tables.status',
      field: 'status',
      mobile: true,
      searchable: true,
      sortable: true,
      defaultSort: false,
      type: FieldType.Text,
      searchableValues: statusToText,
    },
  ],
};

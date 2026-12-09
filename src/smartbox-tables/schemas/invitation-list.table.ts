import { FieldType, TableSchema } from 'src/smartbox-tables/typings';
import { formatUserRole, userRoleSearchLabels } from 'src/utils/format-user-role';

export const invitationList: TableSchema = {
  countPerPage: 20,
  fields: [
    {
      name: 'application.tables.email',
      field: 'email',
      mobile: true,
      searchable: true,
      sortable: true,
      defaultSort: true,
      type: FieldType.Email,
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
  ],
};

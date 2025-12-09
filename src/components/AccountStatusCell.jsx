import React from 'react';

const AccountStatusCell = ({ account, isEditingStatus, onStatusChange, statusBadgeClass }) => {
  if (isEditingStatus) {
    return (
      <select
        className="form-select"
        value={account.status}
        onChange={(e) => onStatusChange(account, e.target.value)}
        autoFocus
      >
        <option value="active">Active (Enabled)</option>
        <option value="inactive">Inactive (Disabled)</option>
        <option value="lost">Lost Card</option>
        <option value="stolen">Stolen Card</option>
        <option value="expired">Expired Card</option>
      </select>
    );
  }

  return (
    <div className="d-flex align-items-center gap-2">
      <span className={statusBadgeClass(account.status)}>
        {account.status?.charAt(0).toUpperCase() + (account.status?.slice(1) || "")}
      </span>
      {account.status !== 'lost' && account.status !== 'stolen' && account.status !== 'expired' && (
        <button
          className={`btn btn-sm ${account.status === 'active' ? 'btn-danger' : 'btn-success'}`}
          onClick={(e) => {
            e.stopPropagation();
            onStatusChange(account, account.status === 'active' ? 'inactive' : 'active');
          }}
          title={account.status === 'active' ? 'Deactivate Account' : 'Activate Account'}
        >
          {account.status === 'active' ? '❌ Deactivate' : '✅ Activate'}
        </button>
      )}
    </div>
  );
};

export default AccountStatusCell;
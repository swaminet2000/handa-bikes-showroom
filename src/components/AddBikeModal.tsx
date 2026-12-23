'use client';

import React, { useState } from 'react';
import { COMMON_SERVICES, todayISO, type BikeRecord, type ServiceStatus } from '@/lib/types';
import { getAuthHeader } from '@/lib/firebase-client';
import { IconPlus, IconX } from './Icons';

interface AddBikeModalProps {
  onClose: () => void;
  onBikeCreated: (bike: BikeRecord) => void;
}

function defaultNextServiceDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function AddBikeModal({ onClose, onBikeCreated }: AddBikeModalProps) {
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [model, setModel] = useState('');
  const [brand, setBrand] = useState('Handa');
  const [variant, setVariant] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [color, setColor] = useState('Radiant Red');
  const [fuelType, setFuelType] = useState<'Petrol' | 'Electric'>('Petrol');
  const [engineNumber, setEngineNumber] = useState('');
  const [chassisNumber, setChassisNumber] = useState('');
  const [odometerKm, setOdometerKm] = useState('0');

  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerAddress, setOwnerAddress] = useState('');

  const [purchaseDate, setPurchaseDate] = useState(todayISO());
  const [warrantyUntil, setWarrantyUntil] = useState('');
  const [insuranceUntil, setInsuranceUntil] = useState('');
  const [nextServiceDueDate, setNextServiceDueDate] = useState(defaultNextServiceDate());
  const [nextServiceDueKm, setNextServiceDueKm] = useState('3000');

  const [servicesNeeded, setServicesNeeded] = useState<string[]>([
    'Full Engine Oil Change',
    'Brake Pad Inspection & Cleaning',
  ]);
  const [customService, setCustomService] = useState('');
  const [serviceStatus, setServiceStatus] = useState<ServiceStatus>('pending');
  const [assignedMechanicName, setAssignedMechanicName] = useState('');
  const [estimatedCost, setEstimatedCost] = useState('1800');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleService(service: string) {
    setServicesNeeded((prev) =>
      prev.includes(service) ? prev.filter((s) => s !== service) : [...prev, service]
    );
  }

  function addCustomService() {
    const trimmed = customService.trim();
    if (!trimmed) return;
    if (!servicesNeeded.includes(trimmed)) {
      setServicesNeeded((prev) => [...prev, trimmed]);
    }
    setCustomService('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (servicesNeeded.length === 0) {
      setError('Select at least one service needed for this booking.');
      return;
    }

    setSubmitting(true);
    try {
      const headers = await getAuthHeader();
      const res = await fetch('/api/bikes', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          registrationNumber: registrationNumber.trim().toUpperCase(),
          model: model.trim(),
          brand: brand.trim() || 'Handa',
          variant: variant.trim() || 'Standard',
          year: Number(year) || new Date().getFullYear(),
          color: color.trim(),
          fuelType,
          engineNumber: engineNumber.trim(),
          chassisNumber: chassisNumber.trim(),
          odometerKm: Number(odometerKm) || 0,
          ownerName: ownerName.trim(),
          ownerPhone: ownerPhone.trim(),
          ownerEmail: ownerEmail.trim(),
          ownerAddress: ownerAddress.trim(),
          purchaseDate,
          warrantyUntil,
          insuranceUntil,
          lastServiceDate: '',
          nextServiceDueDate,
          nextServiceDueKm: Number(nextServiceDueKm) || 0,
          servicesNeeded,
          serviceStatus,
          assignedMechanicName: assignedMechanicName.trim(),
          estimatedCost: Number(estimatedCost) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not add bike record.');
      onBikeCreated(data.bike);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create bike record.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Add New Bike"
    >
      <div className="modal">
        <div className="modal-header">
          <h2 className="modal-title">Add New Bike Booking</h2>
          <button type="button" className="icon-btn" aria-label="Close modal" onClick={onClose}>
            <IconX size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div className="modal-body">
            {error && (
              <div className="alert-banner alert-error" role="alert">
                <span>{error}</span>
              </div>
            )}

            <div className="form-section-title">Bike Information</div>
            <div className="form-grid">
              <div className="md-field">
                <input
                  id="add-reg"
                  className="md-input mono"
                  placeholder=" "
                  value={registrationNumber}
                  onChange={(e) => setRegistrationNumber(e.target.value.toUpperCase())}
                  required
                />
                <label className="md-label" htmlFor="add-reg">Registration Number *</label>
              </div>
              <div className="md-field">
                <input
                  id="add-model"
                  className="md-input"
                  placeholder=" "
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  required
                />
                <label className="md-label" htmlFor="add-model">Model *</label>
              </div>
              <div className="md-field">
                <input
                  id="add-variant"
                  className="md-input"
                  placeholder=" "
                  value={variant}
                  onChange={(e) => setVariant(e.target.value)}
                />
                <label className="md-label" htmlFor="add-variant">Variant</label>
              </div>
              <div className="md-field">
                <input
                  id="add-brand"
                  className="md-input"
                  placeholder=" "
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                />
                <label className="md-label" htmlFor="add-brand">Brand</label>
              </div>
              <div className="md-field">
                <input
                  id="add-year"
                  type="number"
                  min={1995}
                  max={new Date().getFullYear() + 1}
                  className="md-input"
                  placeholder=" "
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                />
                <label className="md-label" htmlFor="add-year">Year</label>
              </div>
              <div className="md-field">
                <input
                  id="add-color"
                  className="md-input"
                  placeholder=" "
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                />
                <label className="md-label" htmlFor="add-color">Color</label>
              </div>
              <div className="md-field">
                <select
                  id="add-fuel"
                  className="md-input md-select"
                  value={fuelType}
                  onChange={(e) => setFuelType(e.target.value as 'Petrol' | 'Electric')}
                >
                  <option value="Petrol">Petrol</option>
                  <option value="Electric">Electric</option>
                </select>
                <label className="md-label md-label-float" htmlFor="add-fuel">Powertrain</label>
              </div>
              <div className="md-field">
                <input
                  id="add-odo"
                  type="number"
                  min={0}
                  className="md-input"
                  placeholder=" "
                  value={odometerKm}
                  onChange={(e) => setOdometerKm(e.target.value)}
                />
                <label className="md-label" htmlFor="add-odo">Current Odometer (km)</label>
              </div>
              <div className="md-field">
                <input
                  id="add-engine"
                  className="md-input mono"
                  placeholder=" "
                  value={engineNumber}
                  onChange={(e) => setEngineNumber(e.target.value)}
                />
                <label className="md-label" htmlFor="add-engine">Engine Number</label>
              </div>
              <div className="md-field">
                <input
                  id="add-chassis"
                  className="md-input mono"
                  placeholder=" "
                  value={chassisNumber}
                  onChange={(e) => setChassisNumber(e.target.value)}
                />
                <label className="md-label" htmlFor="add-chassis">Chassis / VIN Number</label>
              </div>
            </div>

            <div className="form-section-title">Owner Details</div>
            <div className="form-grid">
              <div className="md-field">
                <input
                  id="add-owner-name"
                  className="md-input"
                  placeholder=" "
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  required
                />
                <label className="md-label" htmlFor="add-owner-name">Owner Name *</label>
              </div>
              <div className="md-field">
                <input
                  id="add-owner-phone"
                  className="md-input"
                  placeholder=" "
                  value={ownerPhone}
                  onChange={(e) => setOwnerPhone(e.target.value)}
                  required
                />
                <label className="md-label" htmlFor="add-owner-phone">Mobile Number *</label>
              </div>
              <div className="md-field full">
                <input
                  id="add-owner-email"
                  type="email"
                  className="md-input"
                  placeholder=" "
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                />
                <label className="md-label" htmlFor="add-owner-email">Email Address</label>
              </div>
              <div className="md-field full">
                <input
                  id="add-owner-address"
                  className="md-input"
                  placeholder=" "
                  value={ownerAddress}
                  onChange={(e) => setOwnerAddress(e.target.value)}
                />
                <label className="md-label" htmlFor="add-owner-address">Address</label>
              </div>
            </div>

            <div className="form-section-title">Important Dates &amp; Scheduling</div>
            <div className="form-grid">
              <div className="md-field">
                <input
                  id="add-purchase"
                  type="date"
                  className="md-input"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  required
                />
                <label className="md-label md-label-float" htmlFor="add-purchase">Purchase Date *</label>
              </div>
              <div className="md-field">
                <input
                  id="add-next-due"
                  type="date"
                  className="md-input"
                  value={nextServiceDueDate}
                  onChange={(e) => setNextServiceDueDate(e.target.value)}
                  required
                />
                <label className="md-label md-label-float" htmlFor="add-next-due">Next Service Due Date *</label>
              </div>
              <div className="md-field">
                <input
                  id="add-warranty"
                  type="date"
                  className="md-input"
                  value={warrantyUntil}
                  onChange={(e) => setWarrantyUntil(e.target.value)}
                />
                <label className="md-label md-label-float" htmlFor="add-warranty">Warranty Until</label>
              </div>
              <div className="md-field">
                <input
                  id="add-insurance"
                  type="date"
                  className="md-input"
                  value={insuranceUntil}
                  onChange={(e) => setInsuranceUntil(e.target.value)}
                />
                <label className="md-label md-label-float" htmlFor="add-insurance">Insurance Until</label>
              </div>
              <div className="md-field">
                <input
                  id="add-next-km"
                  type="number"
                  min={0}
                  className="md-input"
                  placeholder=" "
                  value={nextServiceDueKm}
                  onChange={(e) => setNextServiceDueKm(e.target.value)}
                />
                <label className="md-label" htmlFor="add-next-km">Next Service Due (km)</label>
              </div>
              <div className="md-field">
                <input
                  id="add-cost"
                  type="number"
                  min={0}
                  className="md-input"
                  placeholder=" "
                  value={estimatedCost}
                  onChange={(e) => setEstimatedCost(e.target.value)}
                />
                <label className="md-label" htmlFor="add-cost">Estimated Cost (₹)</label>
              </div>
              <div className="md-field">
                <select
                  id="add-status"
                  className="md-input md-select"
                  value={serviceStatus}
                  onChange={(e) => setServiceStatus(e.target.value as ServiceStatus)}
                >
                  <option value="pending">Pending</option>
                  <option value="in_progress">In Progress</option>
                  <option value="done">Done</option>
                </select>
                <label className="md-label md-label-float" htmlFor="add-status">Initial Service Status</label>
              </div>
              <div className="md-field">
                <input
                  id="add-mechanic"
                  className="md-input"
                  placeholder=" "
                  value={assignedMechanicName}
                  onChange={(e) => setAssignedMechanicName(e.target.value)}
                />
                <label className="md-label" htmlFor="add-mechanic">Assigned Mechanic</label>
              </div>
            </div>

            <div className="form-section-title">Services Needed *</div>
            <div className="chip-selector" style={{ marginBottom: 12 }}>
              {COMMON_SERVICES.map((srv) => (
                <button
                  key={srv}
                  type="button"
                  className={`chip-option ${servicesNeeded.includes(srv) ? 'selected' : ''}`}
                  onClick={() => toggleService(srv)}
                >
                  {srv}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <div className="md-field" style={{ flex: 1 }}>
                <input
                  id="add-custom-service"
                  className="md-input"
                  placeholder=" "
                  value={customService}
                  onChange={(e) => setCustomService(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomService();
                    }
                  }}
                />
                <label className="md-label" htmlFor="add-custom-service">Add custom service item</label>
              </div>
              <button type="button" className="btn btn-secondary" onClick={addCustomService}>
                Add
              </button>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <IconPlus size={15} />
              <span>{submitting ? 'Adding Bike…' : 'Add Bike'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { SavedPlan } from '@/types/strategy'

import { getStoredCode } from '../auth'

const BASE_STORAGE_KEY = 'bs_strategy_plans'

function getStorageKey(): string {
    const code = getStoredCode()
    return code ? `${BASE_STORAGE_KEY}_${code}` : BASE_STORAGE_KEY
}

export function getAllPlans(): SavedPlan[] {
    if (typeof window === 'undefined') return []

    try {
        const stored = localStorage.getItem(getStorageKey())
        if (!stored) return []
        return JSON.parse(stored)
    } catch (error) {
        console.error('Error loading plans:', error)
        return []
    }
}

export function savePlan(plan: SavedPlan): void {
    if (typeof window === 'undefined') return

    try {
        const plans = getAllPlans()
        const existingIndex = plans.findIndex(p => p.id === plan.id)

        if (existingIndex >= 0) {
            plans[existingIndex] = {
                ...plan,
                updatedAt: new Date().toISOString()
            }
        } else {
            plans.push({
                ...plan,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            })
        }

        localStorage.setItem(getStorageKey(), JSON.stringify(plans))
    } catch (error) {
        console.error('Error saving plan:', error)
    }
}

export function loadPlan(id: string): SavedPlan | null {
    const plans = getAllPlans()
    return plans.find(p => p.id === id) || null
}

export function deletePlan(id: string): void {
    if (typeof window === 'undefined') return

    try {
        const plans = getAllPlans()
        const filtered = plans.filter(p => p.id !== id)
        localStorage.setItem(getStorageKey(), JSON.stringify(filtered))
    } catch (error) {
        console.error('Error deleting plan:', error)
    }
}

export function exportPlan(id: string): string {
    const plan = loadPlan(id)
    if (!plan) throw new Error('Plan not found')
    return JSON.stringify(plan, null, 2)
}

export function importPlan(jsonData: string): SavedPlan {
    try {
        const plan = JSON.parse(jsonData) as SavedPlan
        // Generate new ID to avoid conflicts
        plan.id = `plan_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
        savePlan(plan)
        return plan
    } catch (error) {
        throw new Error('Invalid plan data')
    }
}

export function generatePlanId(): string {
    return `plan_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

// update v1.1

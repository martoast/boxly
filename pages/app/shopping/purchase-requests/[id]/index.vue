<template>
  <section class="min-h-screen bg-gray-50 pb-20">
    <!-- Header -->
    <div class="bg-white border-b border-gray-200 shadow-sm sticky top-14 md:top-0 z-30">
      <div class="max-w-6xl mx-auto px-4 sm:px-6 py-3 sm:py-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div class="flex items-center gap-2.5 sm:gap-4 min-w-0">
            <NuxtLink :to="listUrl" class="p-2 -ml-2 hover:bg-gray-100 rounded-lg transition-colors">
              <svg class="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
              </svg>
            </NuxtLink>
            <div class="min-w-0 flex-1">
              <h1 class="text-lg sm:text-xl font-bold text-gray-900 flex flex-wrap items-center gap-x-2 gap-y-1">
                {{ request?.request_number }}
                <span v-if="request" :class="['px-2.5 py-0.5 rounded-full text-xs font-medium border', getStatusColor(request.status)]">
                  {{ getStatusLabel(request.status) }}
                </span>
                <!-- Currency Badge -->
                <span v-if="request?.currency" class="px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-600 border border-gray-200">
                  {{ request.currency.toUpperCase() }}
                </span>
              </h1>
              <p class="text-[13px] sm:text-sm text-gray-500 truncate">{{ request?.user?.name }}</p>
              <p class="text-[12px] text-gray-400 truncate sm:hidden">{{ request?.user?.email }}</p>
              <p class="hidden sm:block text-sm text-gray-500 truncate">{{ request?.user?.email }}</p>
            </div>
          </div>
          
          <!-- Actions based on Status -->
          <div v-if="request" class="flex items-center gap-2 sm:gap-3 [&>button]:flex-1 sm:[&>button]:flex-none">
            <!-- Pending Review -> Reject -->
            <button
              v-if="request.status === 'pending_review'"
              @click="showRejectModal = true"
              class="px-4 py-2 bg-white border border-red-300 text-red-600 font-medium rounded-lg hover:bg-red-50 transition-colors"
            >
              {{ t.reject }}
            </button>

            <!-- Paid -> Mark Purchased -->
            <button
              v-if="request.status === 'paid'"
              @click="showPurchaseModal = true"
              :disabled="processing"
              class="px-4 py-2 bg-primary-600 text-white font-medium rounded-lg hover:bg-primary-700 transition-colors shadow-sm flex items-center gap-2 disabled:opacity-50"
            >
              <svg v-if="!processing" class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
              <svg v-else class="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
              {{ processing ? t.processing : t.markPurchased }}
            </button>

            <!-- Edit Menu -->
            <Menu as="div" class="relative ml-2">
                <MenuButton class="p-2 hover:bg-gray-100 rounded-lg transition-colors border border-gray-200 bg-white">
                    <svg class="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
                    </svg>
                </MenuButton>
                <transition
                    enter-active-class="transition duration-100 ease-out"
                    enter-from-class="transform scale-95 opacity-0"
                    enter-to-class="transform scale-100 opacity-100"
                    leave-active-class="transition duration-75 ease-in"
                    leave-from-class="transform scale-100 opacity-100"
                    leave-to-class="transform scale-95 opacity-0"
                >
                    <MenuItems class="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-100 focus:outline-none z-50 origin-top-right">
                        <div class="p-1">
                            <MenuItem v-slot="{ active }">
                                <NuxtLink 
                                    :to="`/app/shopping/purchase-requests/${request.id}/edit`"
                                    :class="[active ? 'bg-gray-50' : '', 'group flex w-full items-center rounded-md px-2 py-2 text-sm text-gray-900']"
                                >
                                    <svg class="mr-2 h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                                    {{ t.editFullDetails }}
                                </NuxtLink>
                            </MenuItem>
                            <MenuItem v-slot="{ active }">
                                <button 
                                    @click="showDeleteModal = true"
                                    :class="[active ? 'bg-red-50 text-red-700' : 'text-red-600', 'group flex w-full items-center rounded-md px-2 py-2 text-sm']"
                                >
                                    <svg class="mr-2 h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                    {{ t.deleteRequest }}
                                </button>
                            </MenuItem>
                        </div>
                    </MenuItems>
                </transition>
            </Menu>

          </div>
        </div>
      </div>
    </div>

    <div v-if="loading" class="flex justify-center py-20">
      <div class="w-10 h-10 border-4 border-primary-200 border-t-primary-600 rounded-full animate-spin"></div>
    </div>

    <div v-else-if="request" class="max-w-6xl mx-auto px-4 sm:px-6 mt-8 space-y-6">
      
      <!-- Reject Note -->
      <div v-if="request.status === 'rejected'" class="bg-red-50 border border-red-200 rounded-xl p-4 text-red-800">
        <strong>{{ t.rejected }}:</strong> {{ request.admin_notes }}
      </div>

      <!-- Success Note -->
      <div v-if="request.status === 'purchased'" class="bg-green-50 border border-green-200 rounded-xl p-4 text-green-800 flex items-center gap-3">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
        <div>
          <p class="font-medium">{{ t.purchaseComplete }}</p>
          <p class="text-sm">{{ t.purchaseCompleteDesc }}</p>
        </div>
      </div>

      <!-- In-person step 1: the $10/store reservation. Lives above the quote
           banner because it comes first — the trip isn't secured until this
           clears, and until then the link is the only thing to act on. -->
      <div
        v-if="request.source === 'in_person' && !request.deposit_paid_at"
        class="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-4"
      >
        <div class="w-12 h-12 bg-white rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm border border-amber-100">
          <svg class="w-6 h-6 text-amber-600" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
        </div>
        <div class="flex-1 min-w-0">
          <p class="font-semibold text-amber-900">{{ t.depositPending }}</p>
          <p class="text-sm text-amber-700 mt-0.5">
            {{ t.depositPendingDesc }}
            <span class="font-medium">
              {{ request.in_person_store_count }} × ${{ perStoreFeeLabel }} = ${{ Number(request.deposit_amount_usd || 0).toFixed(2) }} USD
            </span>
          </p>

          <div v-if="request.deposit_payment_link" class="mt-3 flex items-stretch gap-2">
            <a
              :href="request.deposit_payment_link"
              target="_blank"
              rel="noopener"
              class="flex-1 min-w-0 truncate px-3 py-2 rounded-lg bg-white border border-amber-100 text-xs text-amber-800 font-mono hover:underline self-stretch flex items-center"
              :title="request.deposit_payment_link"
            >{{ request.deposit_payment_link }}</a>
            <button
              type="button"
              @click="copyDepositLink"
              class="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-amber-200 hover:bg-amber-100 text-amber-800 text-sm font-medium rounded-lg transition-colors flex-shrink-0"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>
              {{ t.copy }}
            </button>
          </div>

          <button
            type="button"
            @click="remintDepositLink"
            :disabled="remintingDeposit"
            class="mt-2 text-xs font-medium text-amber-800 hover:text-amber-900 underline disabled:opacity-50"
          >
            {{ remintingDeposit ? t.processing : (request.deposit_payment_link ? t.remintDepositLink : t.createDepositLink) }}
          </button>
        </div>
      </div>

      <!-- Same visit, deposit cleared — a one-line receipt so it's obvious the
           trip is secured and what's still owed is the goods themselves. -->
      <div
        v-else-if="request.source === 'in_person' && request.deposit_paid_at"
        class="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-center gap-3"
      >
        <svg class="w-5 h-5 text-emerald-600 flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
        <p class="text-sm text-emerald-800">
          {{ t.depositPaid }}
          <span class="font-medium">${{ Number(request.deposit_amount_usd || 0).toFixed(2) }} USD</span>
          · {{ request.in_person_store_count }} {{ request.in_person_store_count === 1 ? t.storeSingular : t.storePlural }}
        </p>
      </div>

      <!-- Stripe payment link banner — once a Stripe invoice has been
           created, surface the link here so the operator can re-share
           it or open it to verify the invoice on Stripe's hosted page. -->
      <div v-if="request.payment_link && request.payment_method === 'stripe'" class="bg-indigo-50 border border-indigo-200 rounded-xl p-4 flex items-start gap-4">
        <div class="w-12 h-12 bg-white rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm border border-indigo-100">
          <svg class="w-7 h-7 text-indigo-600" viewBox="0 0 24 24" fill="currentColor">
            <path d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.591-7.305z"/>
          </svg>
        </div>
        <div class="flex-1 min-w-0">
          <p class="font-semibold text-indigo-900">{{ t.stripeLinkReady }}</p>
          <p class="text-sm text-indigo-700 mt-0.5">{{ t.stripeLinkReadyDesc }}</p>
          <div class="mt-3 flex items-stretch gap-2">
            <a
              :href="request.payment_link"
              target="_blank"
              rel="noopener"
              class="flex-1 min-w-0 truncate px-3 py-2 rounded-lg bg-white border border-indigo-100 text-xs text-indigo-700 font-mono hover:underline self-stretch flex items-center"
              :title="request.payment_link"
            >{{ request.payment_link }}</a>
            <button
              type="button"
              @click="copyPaymentLink"
              class="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-indigo-200 hover:bg-indigo-100 text-indigo-700 text-sm font-medium rounded-lg transition-colors flex-shrink-0"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>
              {{ t.copy }}
            </button>
            <a
              :href="request.payment_link"
              target="_blank"
              rel="noopener"
              class="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition-colors flex-shrink-0"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/></svg>
              {{ t.openLink }}
            </a>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <!-- Items List -->
        <div class="lg:col-span-2 space-y-6">
          <div class="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div class="px-6 py-4 border-b border-gray-100 bg-gray-50 flex flex-wrap justify-between items-center gap-3">
              <h3 class="font-semibold text-gray-900">{{ t.items }} ({{ request.items?.length || 0 }})</h3>
              <div class="flex items-center gap-3">
                <span v-if="request.status !== 'pending_review'" class="text-sm text-gray-500">{{ headerTotal.label }}: ${{ headerTotal.amount.toFixed(2) }} USD</span>
                <span v-else class="text-xs text-gray-500">{{ t.unavailableExcluded }}</span>
                <button
                  v-if="canEditItems"
                  type="button"
                  @click="openAddItemModal"
                  class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary-600 text-white text-xs font-semibold rounded-lg hover:bg-primary-700 transition-colors"
                >
                  <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 4v16m8-8H4"/></svg>
                  {{ t.addItem }}
                </button>
              </div>
            </div>

            <div v-if="!request.items?.length" class="p-12 text-center text-sm text-gray-500">
              {{ t.noItems }}
            </div>

            <!-- Items grouped by store domain — each group is one US store
                 Velonie will check out at, so shipping + sales tax inputs
                 live in the group footer (pending_review only). -->
            <div class="divide-y divide-gray-200">
              <div v-for="group in itemGroups" :key="group.domain" class="bg-white">
                <div class="px-6 py-3 bg-gray-50/60 border-b border-gray-100 flex items-center justify-between">
                  <div class="flex items-center gap-2">
                    <span class="inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-semibold rounded-full bg-white border border-gray-200 text-gray-700">
                      <svg class="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7h18M5 7v12a2 2 0 002 2h10a2 2 0 002-2V7M9 7V4a3 3 0 016 0v3"/></svg>
                      {{ group.domain }}
                    </span>
                    <span class="text-xs text-gray-500">· {{ group.items.length }} {{ t.items.toLowerCase() }}</span>
                  </div>
                  <span class="text-xs text-gray-500">${{ groupSubtotalUsd(group).toFixed(2) }} USD</span>
                </div>
                <div class="divide-y divide-gray-100">
                  <div v-for="(item, index) in group.items" :key="item.id" class="p-6">
                <div class="flex gap-4 items-start">
                  <!-- Image Thumbnail -->
                  <a
                    v-if="item.image_full_url"
                    :href="item.image_full_url"
                    target="_blank"
                    class="w-20 h-20 flex-shrink-0 bg-gray-100 rounded-lg overflow-hidden border border-gray-200 relative group"
                    :title="t.viewImage"
                  >
                    <img :src="item.image_full_url" class="w-full h-full object-cover" alt="Product Image">
                  </a>
                  <div v-else class="w-20 h-20 flex-shrink-0 bg-gray-100 rounded-lg flex items-center justify-center text-gray-400 font-bold text-sm border border-gray-200">
                    {{ index + 1 }}
                  </div>

                  <div class="flex-1 min-w-0">
                    <div class="flex items-start justify-between gap-3">
                      <div class="min-w-0">
                        <h4 class="font-medium text-gray-900 text-lg leading-snug">{{ item.product_name }}</h4>
                        <a v-if="item.product_url" :href="item.product_url" target="_blank" class="text-sm text-blue-600 hover:underline flex items-center gap-1 mt-1 w-fit">
                          {{ truncateUrl(item.product_url) }}
                          <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path></svg>
                        </a>
                        <!-- Said out loud, not pasted: an empty href would link
                             to this very page, and the shopper needs to SEE that
                             this one is hers to find. -->
                        <p v-else class="text-sm text-gray-400 mt-1">{{ t.noUrl }}</p>
                      </div>
                      <!-- Per-item delete (editable through `paid`) -->
                      <button
                        v-if="canEditItems"
                        type="button"
                        @click="onDeleteItem(item)"
                        :disabled="itemBusy[item.id]"
                        class="text-gray-400 hover:text-red-600 hover:bg-red-50 p-1.5 rounded-lg transition-colors flex-shrink-0"
                        :title="t.deleteItem"
                      >
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                      </button>
                    </div>

                    <!-- Editable price + qty (open through `paid`) -->
                    <div v-if="canEditItems" class="grid grid-cols-2 gap-3 mt-3">
                      <div>
                        <label class="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1">{{ t.price }} USD</label>
                        <div class="relative">
                          <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
                          <input
                            type="number" step="0.01" min="0"
                            :value="itemDraft(item.id, 'price', item.price)"
                            @input="setItemDraft(item.id, 'price', $event.target.value)"
                            @blur="commitItemEdit(item)"
                            @keydown.enter.prevent="$event.target.blur()"
                            class="w-full text-sm pl-6 pr-2 py-1.5 rounded border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500"
                          />
                        </div>
                      </div>
                      <div>
                        <label class="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1">{{ t.qty }}</label>
                        <input
                          type="number" step="1" min="1"
                          :value="itemDraft(item.id, 'quantity', item.quantity)"
                          @input="setItemDraft(item.id, 'quantity', $event.target.value)"
                          @blur="commitItemEdit(item)"
                          @keydown.enter.prevent="$event.target.blur()"
                          class="w-full text-sm px-2 py-1.5 rounded border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500"
                        />
                      </div>
                    </div>

                    <!-- Display-only (after the editing window closes) -->
                    <div v-else class="grid grid-cols-3 gap-3 text-sm mt-3">
                      <div class="bg-gray-50 p-2 rounded border border-gray-100">
                        <span class="text-xs text-gray-500 block uppercase">{{ t.qty }}</span>
                        <span class="font-semibold">{{ item.quantity }}</span>
                      </div>
                      <div class="bg-gray-50 p-2 rounded border border-gray-100">
                        <span class="text-xs text-gray-500 block uppercase">{{ t.price }}</span>
                        <span class="font-semibold">${{ Number(item.price).toFixed(2) }}</span>
                      </div>
                      <div class="bg-gray-50 p-2 rounded border border-gray-100">
                        <span class="text-xs text-gray-500 block uppercase">{{ t.subtotal }}</span>
                        <span class="font-semibold">${{ (item.price * item.quantity).toFixed(2) }}</span>
                      </div>
                    </div>

                    <!-- Line subtotal — live while items are editable -->
                    <div v-if="canEditItems" class="mt-2 text-sm">
                      <span class="text-gray-500">{{ t.subtotal }}:</span>
                      <span class="font-semibold text-gray-900 ml-1">${{ (Number(itemDraft(item.id, 'price', item.price)) * Number(itemDraft(item.id, 'quantity', item.quantity))).toFixed(2) }} USD</span>
                    </div>

                    <!-- Options -->
                    <div v-if="item.options && Object.keys(item.options).length > 0" class="flex flex-wrap gap-2 mt-3">
                      <span v-for="(val, key) in item.options" :key="key" class="text-xs bg-primary-50 text-primary-700 border border-primary-100 px-2 py-1 rounded">
                        <strong>{{ key }}:</strong> {{ val }}
                      </span>
                    </div>

                    <!-- Notes from customer -->
                    <div v-if="item.notes" class="mt-3 text-sm bg-yellow-50 text-yellow-800 p-3 rounded border border-yellow-100">
                      <span class="font-bold text-xs uppercase block mb-1 text-yellow-600">{{ t.customerNotes }}</span>
                      {{ item.notes }}
                    </div>

                    <!-- Stock status toggle (open through `paid`) -->
                    <div v-if="canEditItems" class="mt-3 flex items-center gap-2">
                      <span class="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">{{ t.status }}:</span>
                      <button
                        type="button"
                        @click="setItemStock(item, 'available')"
                        :disabled="itemBusy[item.id]"
                        :class="[
                          'px-2.5 py-1 text-xs font-semibold rounded-lg border transition-colors',
                          item.stock_status === 'available'
                            ? 'bg-green-600 text-white border-green-600'
                            : 'bg-white text-green-700 border-green-300 hover:bg-green-50',
                        ]"
                      >{{ t.stockAvailable }}</button>
                      <button
                        type="button"
                        @click="setItemStock(item, 'unavailable')"
                        :disabled="itemBusy[item.id]"
                        :class="[
                          'px-2.5 py-1 text-xs font-semibold rounded-lg border transition-colors',
                          item.stock_status === 'unavailable'
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-white text-red-700 border-red-300 hover:bg-red-50',
                        ]"
                      >{{ t.stockUnavailable }}</button>
                      <button
                        v-if="item.stock_status && item.stock_status !== 'unverified'"
                        type="button"
                        @click="setItemStock(item, 'unverified')"
                        :disabled="itemBusy[item.id]"
                        class="px-1.5 py-1 text-xs text-gray-500 hover:text-gray-800 underline"
                      >{{ t.resetStock }}</button>
                    </div>

                    <!-- Stock badge (after the editing window closes) -->
                    <div v-else-if="item.stock_status && item.stock_status !== 'unverified'" class="mt-3">
                      <span
                        :class="[
                          'inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full border',
                          item.stock_status === 'available'
                            ? 'bg-green-50 text-green-700 border-green-200'
                            : 'bg-red-50 text-red-700 border-red-200',
                        ]"
                      >
                        {{ item.stock_status === 'available' ? t.stockAvailable : t.stockUnavailable }}
                      </span>
                    </div>
                  </div>
                </div>
                  </div>
                </div>

              </div>
            </div>
          </div>

          <!-- C5: the engine's checkout quote per store, with evidence (automatic quote) -->
          <StoreQuotesCard v-if="request.store_quotes?.length" :quotes="request.store_quotes" team />

          <!-- Quote settings + preview + send (pending_review only) -->
          <div v-if="request.status === 'pending_review'" class="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div class="px-6 py-4 border-b border-gray-100 bg-gray-50">
              <h3 class="font-semibold text-gray-900">{{ t.quoteSettings }}</h3>
              <p class="text-xs text-gray-500 mt-0.5">{{ t.quoteSettingsDesc }}</p>
            </div>

            <div class="p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <!-- THE number. Everything the receipts add up to, across every
                   store — products, store shipping, sales tax, all of it. -->
              <div class="sm:col-span-2">
                <label class="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{{ t.amountSpent }} (USD)</label>
                <div class="relative">
                  <span class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-lg">$</span>
                  <input
                    v-model.number="quoteForm.amount_spent"
                    @input="amountTouched = true"
                    type="number" step="0.01" min="0"
                    class="w-full text-lg font-mono pl-8 pr-3 py-3 rounded-lg border-2 border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    placeholder="0.00"
                  />
                </div>
                <p class="mt-1.5 text-xs text-gray-500 leading-snug">{{ t.amountSpentHint }}</p>
                <p v-if="prefillNote" class="mt-1 text-xs text-amber-700 leading-snug">{{ prefillNote }}</p>
              </div>
              <div>
                <label class="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{{ t.serviceFee }} (%)</label>
                <input v-model.number="quoteForm.processing_fee_percent" type="number" step="0.1" min="0" max="100" class="w-full text-lg font-mono px-3 py-3 rounded-lg border-2 border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500" />
                <p class="mt-1.5 text-xs text-gray-500 leading-snug">{{ t.itemsListReference }}: ${{ itemsSubtotalUsd.toFixed(2) }}</p>
              </div>
              <div class="sm:col-span-3">
                <label class="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{{ t.adminNotes }} <span class="font-normal lowercase text-gray-400">— {{ t.optional }}</span></label>
                <textarea v-model="quoteForm.admin_notes" rows="2" class="w-full text-sm px-3 py-2 rounded border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500" :placeholder="t.adminNotesPlaceholder"></textarea>
              </div>
            </div>

            <!-- Live preview -->
            <div class="px-6 pb-6">
              <div class="bg-gray-50 border border-gray-200 rounded-lg p-4 space-y-2 text-sm">
                <div class="flex justify-between text-gray-700">
                  <span>{{ t.amountSpent }}</span>
                  <span class="font-mono">${{ amountSpentUsd.toFixed(2) }} USD</span>
                </div>
                <div class="flex justify-between text-gray-700">
                  <span>+ {{ t.serviceFee }} ({{ Number(quoteForm.processing_fee_percent || 0).toFixed(1) }}%)</span>
                  <span class="font-mono">${{ feeUsd.toFixed(2) }} USD</span>
                </div>
                <div class="pt-2 border-t border-gray-200 flex justify-between font-semibold text-gray-900">
                  <span>{{ t.totalUsd }}</span>
                  <span class="font-mono">${{ totalUsd.toFixed(2) }} USD</span>
                </div>
                <div class="text-xs text-gray-500 italic">
                  {{ t.usdInvoiceNote }}
                </div>
              </div>

              <button
                type="button"
                @click="onSendQuote"
                :disabled="sendingQuote || !canSendQuote"
                class="mt-4 w-full px-4 py-3 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                <svg v-if="!sendingQuote" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                <svg v-else class="animate-spin w-5 h-5" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
                {{ sendingQuote ? t.sending : t.confirmAndSend }}
              </button>
              <p v-if="!canSendQuote" class="mt-2 text-xs text-gray-500 text-center">{{ noBillableMessage }}</p>
            </div>
          </div>
        </div>

        <!-- Sidebar: what this request made us, then who it's for. -->
        <div class="lg:col-span-1 space-y-6">
          <!-- Finanzas — appears once the PR has actually been quoted. The
               page could show what the customer was billed but never what
               we earned on it, which is the number that matters here. -->
          <div v-if="financials" class="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h3 class="font-semibold text-gray-900 mb-4 border-b pb-2">{{ t.financials }}</h3>
            <div class="space-y-2.5 text-sm">
              <div class="flex justify-between items-baseline">
                <span class="text-gray-500">{{ t.billedTotal }}</span>
                <span class="font-mono font-semibold text-gray-900">${{ financials.billed.toFixed(2) }}</span>
              </div>
              <div class="flex justify-between items-baseline">
                <span class="text-gray-500">{{ t.purchaseCost }}</span>
                <span class="font-mono text-gray-700">${{ financials.cost.toFixed(2) }}</span>
              </div>
              <!-- Broken out only on PRs quoted under the old split-field
                   flow; new quotes carry one all-in cost. -->
              <template v-if="financials.split">
                <div class="flex justify-between items-baseline pl-3 text-xs">
                  <span class="text-gray-400">{{ t.costProducts }}</span>
                  <span class="font-mono text-gray-500">${{ financials.merchandise.toFixed(2) }}</span>
                </div>
                <div v-if="financials.shipping > 0" class="flex justify-between items-baseline pl-3 text-xs">
                  <span class="text-gray-400">{{ t.costShipping }}</span>
                  <span class="font-mono text-gray-500">${{ financials.shipping.toFixed(2) }}</span>
                </div>
                <div v-if="financials.tax > 0" class="flex justify-between items-baseline pl-3 text-xs">
                  <span class="text-gray-400">{{ t.costTax }}</span>
                  <span class="font-mono text-gray-500">${{ financials.tax.toFixed(2) }}</span>
                </div>
              </template>
              <div class="pt-2.5 border-t border-gray-200 flex justify-between items-baseline gap-2">
                <span class="font-semibold text-gray-900">
                  {{ t.boxlyEarnings }}<span v-if="financials.percent" class="font-normal text-gray-500"> ({{ financials.percent }}%)</span>
                </span>
                <span class="font-mono font-bold text-lg text-green-700">${{ financials.earnings.toFixed(2) }}</span>
              </div>
            </div>
            <p v-if="financials.mismatch" class="mt-3 text-xs text-amber-700 leading-snug">{{ t.financialsMismatch }}</p>
            <p class="mt-3 text-xs text-gray-400 leading-snug">{{ t.financialsNote }}</p>
          </div>

          <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
             <h3 class="font-semibold text-gray-900 mb-4 border-b pb-2">{{ t.customerInfo }}</h3>
             <div class="space-y-2 text-sm">
                <p><span class="text-gray-500">{{ t.name }}:</span> {{ request.user?.name }}</p>
                <p><span class="text-gray-500">{{ t.email }}:</span> {{ request.user?.email }}</p>
                <p><span class="text-gray-500">{{ t.phone }}:</span> {{ request.user?.phone }}</p>
                <p><span class="text-gray-500">{{ t.language }}:</span> {{ request.user?.preferred_language }}</p>
             </div>
          </div>
        </div>
      </div>
  
      <!-- Reject Modal -->
      <div v-if="showRejectModal" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div class="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
              <h3 class="text-lg font-bold text-gray-900 mb-2">{{ t.rejectRequest }}</h3>
              <p class="text-sm text-gray-500 mb-4">{{ t.rejectDesc }}</p>
              <textarea 
                  v-model="rejectReason" 
                  rows="3" 
                  class="w-full border border-gray-300 rounded-lg p-2 mb-4 focus:ring-2 focus:ring-red-500 focus:border-red-500"
                  :placeholder="t.reasonPlaceholder"
              ></textarea>
              <div class="flex justify-end gap-3">
                  <button @click="showRejectModal = false" class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg">{{ t.cancel }}</button>
                  <button 
                      @click="handleReject" 
                      :disabled="!rejectReason"
                      class="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
                  >
                      {{ t.confirmReject }}
                  </button>
              </div>
          </div>
      </div>

      <!-- Mark as Purchased Modal -->
      <div v-if="showPurchaseModal" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div class="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
              <div class="flex items-center gap-3 mb-4">
                  <div class="w-12 h-12 rounded-full bg-primary-100 flex items-center justify-center flex-shrink-0">
                      <svg class="w-6 h-6 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
                      </svg>
                  </div>
                  <div>
                      <h3 class="text-lg font-bold text-gray-900">{{ t.confirmPurchaseTitle }}</h3>
                      <p class="text-sm text-gray-500">{{ t.confirmPurchaseSubtitle }}</p>
                  </div>
              </div>
              
              <div class="bg-gray-50 rounded-lg p-4 mb-4 space-y-2">
                  <p class="text-sm text-gray-700">{{ t.purchaseModalDesc }}</p>
                  <ul class="text-sm text-gray-600 space-y-1 ml-4 list-disc">
                      <li>{{ t.purchaseModalPoint1 }}</li>
                      <li>{{ t.purchaseModalPoint2 }}</li>
                      <li>{{ t.purchaseModalPoint3 }}</li>
                  </ul>
              </div>

              <div class="flex justify-end gap-3">
                  <button 
                      @click="showPurchaseModal = false" 
                      :disabled="processing"
                      class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
                  >
                      {{ t.cancel }}
                  </button>
                  <button 
                      @click="handleMarkPurchased" 
                      :disabled="processing"
                      class="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors disabled:opacity-50 flex items-center gap-2"
                  >
                      <svg v-if="!processing" class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
                      </svg>
                      <svg v-else class="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      {{ processing ? t.processing : t.confirmPurchase }}
                  </button>
              </div>
          </div>
      </div>

      <!-- Add Item Modal — open through `paid` so admin can patch in a
           substituted product before clicking "Marcar como Comprado". -->
      <div v-if="showAddItemModal" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div class="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl">
              <h3 class="text-lg font-bold text-gray-900 mb-1">{{ t.addItemTitle }}</h3>
              <p class="text-sm text-gray-500 mb-5">{{ t.addItemSubtitle }}</p>

              <div class="space-y-3">
                  <div>
                      <label class="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{{ t.addItemName }}</label>
                      <input v-model="addItemForm.product_name" type="text" class="w-full px-3 py-2 text-sm rounded border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500" :placeholder="t.addItemNamePh" />
                  </div>
                  <div>
                      <label class="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{{ t.addItemUrl }} <span class="font-normal lowercase text-gray-400">— {{ t.optional }}</span></label>
                      <input v-model="addItemForm.product_url" type="url" class="w-full px-3 py-2 text-sm rounded border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500" placeholder="https://..." />
                  </div>
                  <div class="grid grid-cols-2 gap-3">
                      <div>
                          <label class="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{{ t.addItemPrice }} (USD)</label>
                          <div class="relative">
                              <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
                              <input v-model.number="addItemForm.price" type="number" step="0.01" min="0" class="w-full text-sm pl-6 pr-2 py-2 rounded border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500" />
                          </div>
                      </div>
                      <div>
                          <label class="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{{ t.qty }}</label>
                          <input v-model.number="addItemForm.quantity" type="number" step="1" min="1" class="w-full text-sm px-2 py-2 rounded border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500" />
                      </div>
                  </div>
                  <div>
                      <label class="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{{ t.addItemNotes }} <span class="font-normal lowercase text-gray-400">— {{ t.optional }}</span></label>
                      <textarea v-model="addItemForm.notes" rows="2" class="w-full px-3 py-2 text-sm rounded border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500"></textarea>
                  </div>
              </div>

              <p v-if="addItemError" class="mt-3 text-xs text-red-600">{{ addItemError }}</p>

              <div class="flex justify-end gap-3 mt-5">
                  <button @click="closeAddItemModal" :disabled="addItemSaving" class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50">{{ t.cancel }}</button>
                  <button
                      @click="submitAddItem"
                      :disabled="addItemSaving || !addItemForm.product_name || addItemForm.price === '' || !addItemForm.quantity"
                      class="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                      {{ addItemSaving ? t.adding : t.addItem }}
                  </button>
              </div>
          </div>
      </div>

      <!-- Delete Confirmation Modal -->
      <div v-if="showDeleteModal" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div class="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
              <div class="flex items-center gap-3 mb-4">
                  <div class="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                      <svg class="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                      </svg>
                  </div>
                  <div>
                      <h3 class="text-lg font-bold text-gray-900">{{ t.deleteConfirmTitle }}</h3>
                      <p class="text-sm text-gray-500">{{ t.deleteConfirmSubtitle }}</p>
                  </div>
              </div>
              
              <p class="text-sm text-gray-600 mb-4">{{ t.deleteConfirmDesc }}</p>

              <div class="flex justify-end gap-3">
                  <button 
                      @click="showDeleteModal = false" 
                      class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                  >
                      {{ t.cancel }}
                  </button>
                  <button 
                      @click="confirmDelete" 
                      class="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
                  >
                      {{ t.confirmDelete }}
                  </button>
              </div>
          </div>
      </div>
      </div>
  
    </section>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { Menu, MenuButton, MenuItems, MenuItem } from '@headlessui/vue';

definePageMeta({
  layout: 'shopping',
  middleware: ['auth', 'shopping']
});

const route = useRoute();
const router = useRouter();
// back to the list as it was left (its search, filters and page), not an empty one (Alex 2026-12-09)
const listUrl = useState("pr-list-url:shopping", () => "/app/shopping/purchase-requests");
const { $customFetch, $toast } = useNuxtApp();
const { t: createTranslations } = useLanguage();
const user = useUser().value;

const translations = {
  createQuote: { es: 'Crear Cotización', en: 'Create Quote' },
  reject: { es: 'Rechazar', en: 'Reject' },
  markPurchased: { es: 'Marcar como Comprado', en: 'Mark as Purchased' },
  markAsPaid: { es: 'Marcar como Pagado', en: 'Mark as Paid' },
  processing: { es: 'Procesando...', en: 'Processing...' },
  rejected: { es: 'Rechazado', en: 'Rejected' },
  purchaseComplete: { es: 'Compra Completada', en: 'Purchase Complete' },
  purchaseCompleteDesc: { 
    es: 'Los artículos se han convertido en una orden de envío y están esperando llegada.', 
    en: 'Items have been converted to a shipping order and are awaiting arrival.' 
  },
  awaitingBankTransfer: { es: 'Esperando Transferencia Bancaria', en: 'Awaiting Bank Transfer' },
  awaitingBankTransferDesc: { 
    es: 'El cliente ha recibido las instrucciones de pago por NU Bank. Una vez confirmes el pago, podrás proceder con la compra.', 
    en: 'Customer has received NU Bank payment instructions. Once you confirm payment, you can proceed with the purchase.' 
  },
  confirmPaymentReceived: { es: 'Confirmar Pago Recibido', en: 'Confirm Payment Received' },
  items: { es: 'Artículos', en: 'Items' },
  estMerchandise: { es: 'Total', en: 'Total' },
  billedTotal: { es: 'Cobrado al cliente', en: 'Billed to customer' },
  financials: { es: 'Finanzas', en: 'Financials' },
  purchaseCost: { es: 'Costo de compra', en: 'Purchase cost' },
  costProducts: { es: 'Productos', en: 'Products' },
  costShipping: { es: 'Envío en tiendas', en: 'Store shipping' },
  costTax: { es: 'Impuestos', en: 'Sales tax' },
  boxlyEarnings: { es: 'Ganancia Boxly', en: 'Boxly earnings' },
  financialsNote: {
    es: 'La comisión es la ganancia de esta solicitud. El envío de la caja a México se cobra y se gana aparte.',
    en: 'The commission is what this request earned. Shipping the box to Mexico is billed and earned separately.',
  },
  financialsMismatch: {
    es: 'Costo + comisión no cuadra con lo cobrado — la factura se modificó en Stripe.',
    en: "Cost + commission doesn't match what was billed — the invoice was edited in Stripe.",
  },
  qty: { es: 'Cant', en: 'Qty' },
  price: { es: 'Precio', en: 'Price' },
  subtotal: { es: 'Subtotal', en: 'Subtotal' },
  customerNotes: { es: 'Notas del Cliente', en: 'Customer Notes' },
  financials: { es: 'Finanzas', en: 'Financials' },
  calculateQuote: { es: 'Calcular Cotización', en: 'Calculate Quote' },
  yourCost: { es: 'Costo', en: 'Cost' },
  yourMargin: { es: 'Ganancia', en: 'Margin' },
  customerPays: { es: 'Cliente Paga', en: 'Customer Pays' },
  paymentMethod: { es: 'Método de Pago', en: 'Payment Method' },
  stripeLink: { es: 'Enlace de Pago Stripe', en: 'Stripe Payment Link' },
  stripeLinkReady: { es: 'Cotización Stripe enviada', en: 'Stripe invoice sent' },
  stripeLinkReadyDesc: {
    es: 'El cliente recibió un email con el enlace de pago. Aquí está por si necesitas reenviarlo o verificarlo.',
    en: 'Customer received an email with the payment link. Here it is if you need to resend or verify it.',
  },
  openLink: { es: 'Abrir', en: 'Open' },
  copy: { es: 'Copiar', en: 'Copy' },
  copied: { es: 'Copiado', en: 'Copied' },
  depositPending: { es: 'Reserva de la visita sin pagar', en: 'Visit reservation unpaid' },
  depositPendingDesc: {
    es: 'La visita se aparta cuando el cliente pague este link. En cuanto lo haga, la solicitud pasa sola a revisión pendiente.',
    en: 'The visit is secured once the customer pays this link. When they do, the request moves itself to pending review.',
  },
  depositPaid: { es: 'Reserva de la visita pagada:', en: 'Visit reservation paid:' },
  remintDepositLink: { es: 'Generar un link nuevo', en: 'Generate a new link' },
  createDepositLink: { es: 'Generar link de reserva', en: 'Generate reservation link' },
  storeSingular: { es: 'tienda', en: 'store' },
  storePlural: { es: 'tiendas', en: 'stores' },
  depositLinkGenerated: { es: 'Link generado', en: 'Link generated' },
  customerInfo: { es: 'Cliente', en: 'Customer Info' },
  name: { es: 'Nombre', en: 'Name' },
  email: { es: 'Email', en: 'Email' },
  phone: { es: 'Teléfono', en: 'Phone' },
  language: { es: 'Idioma', en: 'Language' },
  rejectRequest: { es: 'Rechazar Solicitud', en: 'Reject Request' },
  rejectDesc: { es: 'Por favor indica la razón del rechazo. Esto se enviará al cliente.', en: 'Please provide a reason. This will be sent to the customer.' },
  reasonPlaceholder: { es: 'Ej: Artículos prohibidos, fuera de stock...', en: 'Ex: Prohibited items, out of stock...' },
  cancel: { es: 'Cancelar', en: 'Cancel' },
  confirmReject: { es: 'Confirmar Rechazo', en: 'Confirm Reject' },
  editFullDetails: { es: 'Editar Detalles', en: 'Edit Full Details' },
  deleteRequest: { es: 'Eliminar Solicitud', en: 'Delete Request' },
  confirmPurchaseTitle: { es: 'Confirmar Compra', en: 'Confirm Purchase' },
  confirmPurchaseSubtitle: { es: '¿Compraste estos artículos?', en: 'Did you purchase these items?' },
  confirmPurchase: { es: 'Sí, Compré Todo', en: 'Yes, I Purchased Everything' },
  purchaseModalDesc: { es: 'Esta acción hará lo siguiente:', en: 'This action will:' },
  purchaseModalPoint1: { es: 'Marcar la solicitud como "Comprado"', en: 'Mark the request as "Purchased"' },
  purchaseModalPoint2: { es: 'Agregar los artículos a la orden de envío del cliente', en: 'Add items to the customer\'s shipping order' },
  purchaseModalPoint3: { es: 'Notificar al cliente que los artículos están en camino', en: 'Notify the customer that items are on the way' },
  confirmPaymentTitle: { es: 'Confirmar Pago', en: 'Confirm Payment' },
  confirmPaymentSubtitle: { es: '¿Recibiste la transferencia?', en: 'Did you receive the transfer?' },
  confirmPaymentDesc: { es: 'Confirma que recibiste el pago por transferencia bancaria en la cuenta NU.', en: 'Confirm that you received the bank transfer payment to the NU account.' },
  // Unified quote flow
  status: { es: 'Estado', en: 'Status' },
  stockAvailable: { es: 'Disponible', en: 'Available' },
  stockUnavailable: { es: 'No disponible', en: 'Unavailable' },
  resetStock: { es: 'Restablecer', en: 'Reset' },
  deleteItem: { es: 'Eliminar artículo', en: 'Delete item' },
  addItem: { es: 'Agregar artículo', en: 'Add item' },
  addItemTitle: { es: 'Agregar artículo a la solicitud', en: 'Add item to request' },
  addItemSubtitle: { es: 'Útil cuando el cliente cambia lo que pidió después del pago.', en: 'Useful when the customer swaps what they ordered after payment.' },
  addItemName: { es: 'Nombre del producto', en: 'Product name' },
  addItemNamePh: { es: 'Ej: Nike Air Max 90, talla 9', en: 'Ex: Nike Air Max 90, size 9' },
  addItemUrl: { es: 'Link del producto', en: 'Product URL' },
  addItemPrice: { es: 'Precio', en: 'Price' },
  addItemNotes: { es: 'Notas internas', en: 'Internal notes' },
  adding: { es: 'Agregando...', en: 'Adding...' },
  noItems: { es: 'No hay artículos en esta solicitud', en: 'No items in this request' },
  unavailableExcluded: { es: 'Artículos no disponibles se excluyen del total', en: 'Unavailable items are excluded from the total' },
  quoteSettings: { es: 'Configurar Cotización', en: 'Quote Settings' },
  quoteSettingsDesc: { es: 'Pon lo que gastaste en total. Boxly le suma la comisión y eso es lo que se le cobra al cliente.', en: 'Enter what you spent in total. Boxly adds the commission on top — that is what the customer is billed.' },
  amountSpent: { es: 'Total gastado en las tiendas', en: 'Total spent at the stores' },
  amountSpentHint: {
    es: 'La suma exacta de todos tus recibos — productos, envío e impuestos de todas las tiendas. Un solo número.',
    en: 'The exact sum of every receipt — products, shipping and tax across all stores. One number.',
  },
  itemsListReference: { es: 'Ref. precios de la lista', en: 'Ref. list prices' },
  prefillFromBreakdown: {
    es: 'Prellenado con lo que ya se había capturado (productos + envío + impuestos). Verifícalo contra tus recibos.',
    en: 'Prefilled from what was already captured (products + shipping + tax). Check it against your receipts.',
  },
  prefillFromList: {
    es: 'Prellenado con los precios de la lista. Cámbialo por lo que realmente gastaste.',
    en: 'Prefilled from the list prices. Replace it with what you actually spent.',
  },
  amountSpentRequired: { es: 'Escribe cuánto gastaste para enviar la cotización.', en: 'Enter what you spent to send the quote.' },
  serviceFee: { es: 'Comisión Boxly', en: 'Boxly commission' },
  adminNotes: { es: 'Notas para el cliente', en: 'Notes to customer' },
  adminNotesPlaceholder: { es: 'Aparecerá en el correo de cotización...', en: 'Will appear in the quote email...' },
  optional: { es: 'opcional', en: 'optional' },
  totalUsd: { es: 'Total a cobrar', en: 'Total to bill' },
  usdInvoiceNote: {
    es: 'La factura se emite en USD. Stripe muestra el monto convertido a MXN al cliente y su banco hace la conversión al pagar.',
    en: 'Invoice is issued in USD. Stripe shows the MXN-converted amount to the customer; their bank handles conversion at payment time.',
  },
  confirmAndSend: { es: 'Confirmar y Enviar Cotización', en: 'Confirm & Send Quote' },
  sending: { es: 'Enviando...', en: 'Sending...' },
  noBillableItems: { es: 'Marca al menos un artículo como disponible para enviar la cotización.', en: 'Mark at least one item as available to send the quote.' },
  confirmPaymentAmount: { es: 'Monto esperado', en: 'Expected amount' },
  yesPaymentReceived: { es: 'Sí, Pago Recibido', en: 'Yes, Payment Received' },
  deleteConfirmTitle: { es: 'Eliminar Solicitud', en: 'Delete Request' },
  deleteConfirmSubtitle: { es: 'Esta acción no se puede deshacer', en: 'This action cannot be undone' },
  deleteConfirmDesc: { es: '¿Estás seguro de que deseas eliminar esta solicitud de compra? Toda la información asociada se perderá permanentemente.', en: 'Are you sure you want to delete this purchase request? All associated information will be permanently lost.' },
  confirmDelete: { es: 'Sí, Eliminar', en: 'Yes, Delete' },
  viewImage: { es: 'Ver Imagen', en: 'View Image' },
  noUrl: { es: 'Sin link — buscar en tienda', en: 'No link — find in store' },
};

const t = createTranslations(translations);
const request = ref(null);
const loading = ref(true);
const processing = ref(false);
const showRejectModal = ref(false);
const showPurchaseModal = ref(false);
const showDeleteModal = ref(false);
const showAddItemModal = ref(false);
const addItemSaving = ref(false);
const addItemError = ref(null);
const addItemForm = ref({ product_name: '', product_url: '', price: '', quantity: 1, notes: '' });
const rejectReason = ref('');

// Unified quote settings (filled in on the detail page, sent to /quote).
//
// One number: what we actually spent at the US stores — every receipt,
// every store, products + shipping + tax included. Splitting it into
// buckets by hand is what used to produce wrong invoices, so we don't.
const quoteForm = ref({
  amount_spent: null,
  processing_fee_percent: 15,
  admin_notes: '',
});
const sendingQuote = ref(false);

// Per-item editing state — keyed by item.id
const itemBusy = ref({});      // request in flight (delete, stock toggle, etc.)
const itemDrafts = ref({});    // unsaved local edits to price/quantity inputs

const itemDraft = (id, field, fallback) => {
  const d = itemDrafts.value[id];
  if (d && d[field] !== undefined) return d[field];
  return fallback ?? '';
};
const setItemDraft = (id, field, value) => {
  if (! itemDrafts.value[id]) itemDrafts.value[id] = {};
  itemDrafts.value[id][field] = value;
};
const clearItemDraft = (id) => {
  delete itemDrafts.value[id];
};

// Currency helpers
const currencySymbol = computed(() => {
  return request.value?.currency === 'mxn' ? '$' : '$';
});

const currencyLabel = computed(() => {
  const currency = request.value?.currency || 'usd';
  return currency.toUpperCase();
});

const formatCurrency = (amount) => {
  const value = Number(amount || 0).toFixed(2);
  const currency = request.value?.currency || 'usd';
  return `$${value} ${currency.toUpperCase()}`;
};

// Margin percentage for display
const marginPercent = computed(() => {
  const cost = request.value?.items_total || 0;
  if (cost <= 0) return '0';
  const fee = request.value?.processing_fee || 0;
  return ((fee / cost) * 100).toFixed(1);
});

const fetchRequest = async () => {
  loading.value = true;
  try {
    const response = await $customFetch(`${apiNs.value}/purchase-requests/${route.params.id}`);
    request.value = response.data || response; 
  } catch (e) {
    console.error(e);
    $toast.error('Error loading request');
  } finally {
    loading.value = false;
  }
};

const getStatusColor = (status) => {
  const map = {
    pending_review: 'bg-yellow-100 text-yellow-800 border-yellow-200',
    quoted: 'bg-blue-100 text-blue-800 border-blue-200',
    paid: 'bg-primary-100 text-primary-800 border-primary-200',
    purchased: 'bg-green-100 text-green-800 border-green-200',
    rejected: 'bg-red-100 text-red-800 border-red-200',
  };
  return map[status] || 'bg-gray-100 text-gray-800';
};

const getStatusLabel = (status) => status?.replace('_', ' ').toUpperCase();

const truncateUrl = (url) => {
  try {
    let safeUrl = url;
    if (!safeUrl.match(/^https?:\/\//i)) {
        safeUrl = 'https://' + safeUrl;
    }
    const { hostname } = new URL(safeUrl);
    return hostname.replace('www.', '');
  } catch {
    return 'Link';
  }
};

// ---- Unified quote flow ----

// API namespace — admin vs shopping (same page is reused under /shopping)
const apiNs = computed(() => route.path.includes('/shopping/') ? '/shopping' : '/admin');

// Statuses where the line-up is still mutable. Matches ITEM_EDITABLE_STATUSES
// on the backend — pending_review through paid. Once the PR is `purchased`
// the items have been materialised into an Order and edits would silently
// drift the two records apart.
const canEditItems = computed(() => {
  const s = request.value?.status
  return s === 'pending_review' || s === 'quoted' || s === 'paid'
});

// Extract the bare domain from a product URL ("amazon.com", "youngla.com").
// Falls back to "otros" for items missing or with broken URLs so they still
// land in a visible group rather than disappearing.
const extractDomain = (url) => {
  try {
    let safeUrl = url || '';
    if (!safeUrl) return 'otros';
    if (!safeUrl.match(/^https?:\/\//i)) safeUrl = 'https://' + safeUrl;
    const { hostname } = new URL(safeUrl);
    return hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return 'otros';
  }
};

// Items billable in the quote = anything not explicitly marked unavailable.
// (Unverified items still count — the admin can leave them unverified and
// just send the quote, OR explicitly mark unavailable to exclude.)
const billableItems = computed(() =>
  (request.value?.items || []).filter(i => i.stock_status !== 'unavailable'),
);
const billableCount = computed(() => billableItems.value.length);

// Group items (all of them — including unavailable, so the admin can still
// see them in context) by their product_url domain. One group = one store
// Velonie will check out at, so shipping + tax are entered per group.
const itemGroups = computed(() => {
  const items = request.value?.items || [];
  const byDomain = new Map();
  for (const item of items) {
    const d = extractDomain(item.product_url);
    if (!byDomain.has(d)) byDomain.set(d, []);
    byDomain.get(d).push(item);
  }
  return Array.from(byDomain.entries()).map(([domain, items]) => ({ domain, items }));
});

// Sum of price*qty for billable items inside a single store group — used
// for the per-store header and the overall items subtotal.
const groupSubtotalUsd = (group) =>
  group.items
    .filter(i => i.stock_status !== 'unavailable')
    .reduce((sum, i) => {
      const price = Number(itemDraft(i.id, 'price', i.price)) || 0;
      const qty = Number(itemDraft(i.id, 'quantity', i.quantity)) || 0;
      return sum + price * qty;
    }, 0);

const itemsSubtotalUsd = computed(() =>
  itemGroups.value.reduce((s, g) => s + groupSubtotalUsd(g), 0),
);

// Costs this PR already recorded under the old split-fields flow — per-store
// shipping + tax, or the legacy PR-level pair. A request that was mid-quote
// when we switched keeps the real total that was already worked out.
const savedStoreCostsUsd = computed(() => {
  const pr = request.value || {};
  const perStore = Object.values(pr.store_costs || {});
  if (perStore.length) {
    return perStore.reduce(
      (s, c) => s + (Number(c?.shipping) || 0) + (Number(c?.tax) || 0), 0,
    );
  }
  return (Number(pr.shipping_cost) || 0) + (Number(pr.sales_tax) || 0);
});

// The amount starts filled in from everything the PR already knows, and
// follows item edits — until the admin types their own number, which is the
// receipts talking and always wins.
const amountTouched = ref(false);
watch([itemsSubtotalUsd, savedStoreCostsUsd], ([items, saved]) => {
  if (amountTouched.value || request.value?.status !== 'pending_review') return;
  quoteForm.value.amount_spent = Math.round((items + saved) * 100) / 100;
}, { immediate: true });

const prefillNote = computed(() => {
  if (amountTouched.value || request.value?.status !== 'pending_review') return '';
  return savedStoreCostsUsd.value > 0 ? t.value.prefillFromBreakdown : t.value.prefillFromList;
});

// What this request actually earned, read off what the quote wrote to the PR.
// Old PRs kept merchandise, shipping and tax in three columns; new ones fold
// the lot into items_total, so summing all three is the cost either way.
const financials = computed(() => {
  const pr = request.value || {};
  const billed = Number(pr.total_amount) || 0;
  if (billed <= 0) return null;
  const merchandise = Number(pr.items_total) || 0;
  const shipping = Number(pr.shipping_cost) || 0;
  const tax = Number(pr.sales_tax) || 0;
  const cost = Math.round((merchandise + shipping + tax) * 100) / 100;
  const earnings = Math.round((Number(pr.processing_fee) || 0) * 100) / 100;
  return {
    billed, merchandise, shipping, tax, cost, earnings,
    split: shipping > 0 || tax > 0,
    percent: cost > 0 ? (earnings / cost * 100).toFixed(1).replace(/\.0$/, '') : null,
    // Cost + commission should BE the invoice. If it isn't, the invoice was
    // edited in Stripe after the fact and these numbers aren't the whole story.
    mismatch: Math.abs(billed - cost - earnings) > 0.01,
  };
});

// Once a PR has been quoted the header shows what the customer was actually
// billed — PRs quoted under the old split-field math included, since that
// number is stored on the PR. Never quoted (rejected, cancelled): fall back
// to the sum of the list prices.
const headerTotal = computed(() => {
  const billed = Number(request.value?.total_amount) || 0;
  return billed > 0
    ? { label: t.value.billedTotal, amount: billed }
    : { label: t.value.estMerchandise, amount: itemsSubtotalUsd.value };
});

// Invoice math — the whole of it. What we spent, plus commission on it.
const amountSpentUsd = computed(() =>
  Math.round((Number(quoteForm.value.amount_spent) || 0) * 100) / 100,
);

const feeUsd = computed(() => {
  const pct = Number(quoteForm.value.processing_fee_percent) || 0;
  return Math.round(amountSpentUsd.value * (pct / 100) * 100) / 100;
});

const totalUsd = computed(() =>
  Math.round((amountSpentUsd.value + feeUsd.value) * 100) / 100,
);

const canSendQuote = computed(() => billableCount.value > 0 && amountSpentUsd.value > 0);
const noBillableMessage = computed(() => {
  if (billableCount.value === 0) return t.value.noBillableItems;
  if (amountSpentUsd.value <= 0) return t.value.amountSpentRequired;
  return '';
});

// Commit a draft (price or qty) to the backend on blur
const commitItemEdit = async (item) => {
  const draft = itemDrafts.value[item.id];
  if (! draft) return;
  const payload = {};
  if (draft.price !== undefined) payload.price = Number(draft.price);
  if (draft.quantity !== undefined) payload.quantity = parseInt(draft.quantity, 10);
  // Skip no-op edits
  if (
    (payload.price === undefined || payload.price === Number(item.price)) &&
    (payload.quantity === undefined || payload.quantity === Number(item.quantity))
  ) {
    clearItemDraft(item.id);
    return;
  }
  itemBusy.value[item.id] = true;
  try {
    const resp = await $customFetch(`${apiNs.value}/purchase-requests/${request.value.id}/items/${item.id}`, {
      method: 'PUT',
      body: payload,
    });
    const next = resp?.data || resp;
    const idx = request.value.items.findIndex(x => x.id === item.id);
    if (idx >= 0 && next) request.value.items[idx] = { ...request.value.items[idx], ...next };
    clearItemDraft(item.id);
  } catch (e) {
    console.error(e);
    $toast.error(e?.data?.message || 'No se pudo guardar el cambio');
  } finally {
    itemBusy.value[item.id] = false;
  }
};

const setItemStock = async (item, stockStatus) => {
  if (itemBusy.value[item.id]) return;
  itemBusy.value[item.id] = true;
  try {
    const resp = await $customFetch(`${apiNs.value}/purchase-requests/${request.value.id}/items/${item.id}`, {
      method: 'PUT',
      body: { stock_status: stockStatus },
    });
    const next = resp?.data || resp;
    const idx = request.value.items.findIndex(x => x.id === item.id);
    if (idx >= 0 && next) request.value.items[idx] = { ...request.value.items[idx], ...next };
  } catch (e) {
    console.error(e);
    $toast.error(e?.data?.message || 'No se pudo actualizar');
  } finally {
    itemBusy.value[item.id] = false;
  }
};

const openAddItemModal = () => {
  addItemForm.value = { product_name: '', product_url: '', price: '', quantity: 1, notes: '' };
  addItemError.value = null;
  showAddItemModal.value = true;
};

const closeAddItemModal = () => {
  if (addItemSaving.value) return;
  showAddItemModal.value = false;
};

const submitAddItem = async () => {
  if (addItemSaving.value) return;
  addItemSaving.value = true;
  addItemError.value = null;
  try {
    const resp = await $customFetch(`${apiNs.value}/purchase-requests/${request.value.id}/items`, {
      method: 'POST',
      body: {
        product_name: addItemForm.value.product_name,
        product_url:  addItemForm.value.product_url,
        price:        Number(addItemForm.value.price) || 0,
        quantity:     parseInt(addItemForm.value.quantity, 10) || 1,
        notes:        addItemForm.value.notes || null,
      },
    });
    const created = resp?.data || resp;
    if (created && !request.value.items.some(x => x.id === created.id)) {
      request.value.items.push(created);
    }
    showAddItemModal.value = false;
    $toast.success('Artículo agregado');
  } catch (e) {
    console.error(e);
    addItemError.value = e?.data?.message || 'No se pudo agregar el artículo';
  } finally {
    addItemSaving.value = false;
  }
};

const onDeleteItem = async (item) => {
  if (! confirm(`¿Eliminar "${item.product_name}"?`)) return;
  if (itemBusy.value[item.id]) return;
  itemBusy.value[item.id] = true;
  try {
    await $customFetch(`${apiNs.value}/purchase-requests/${request.value.id}/items/${item.id}`, {
      method: 'DELETE',
    });
    request.value.items = request.value.items.filter(x => x.id !== item.id);
    clearItemDraft(item.id);
  } catch (e) {
    console.error(e);
    $toast.error(e?.data?.message || 'No se pudo eliminar el artículo');
  } finally {
    itemBusy.value[item.id] = false;
  }
};

const onSendQuote = async () => {
  if (sendingQuote.value || ! canSendQuote.value) return;
  // Force any in-flight blur to save before sending
  if (Object.keys(itemDrafts.value).length > 0) {
    const pending = (request.value?.items || []).filter(i => itemDrafts.value[i.id]);
    await Promise.all(pending.map(i => commitItemEdit(i)));
  }
  sendingQuote.value = true;
  try {
    const resp = await $customFetch(`${apiNs.value}/purchase-requests/${request.value.id}/quote`, {
      method: 'POST',
      body: {
        amount_spent: amountSpentUsd.value,
        processing_fee_percent: Number(quoteForm.value.processing_fee_percent) || 0,
        admin_notes: quoteForm.value.admin_notes || null,
      },
    });
    request.value = resp?.data || resp;
    $toast.success('Cotización enviada al cliente');
  } catch (e) {
    console.error(e);
    $toast.error(e?.data?.message || 'No se pudo enviar la cotización');
  } finally {
    sendingQuote.value = false;
  }
};

const copyPaymentLink = async () => {
  const link = request.value?.payment_link;
  if (!link) return;
  try {
    await navigator.clipboard.writeText(link);
    $toast.success(t.value.copied);
  } catch (e) {
    $toast.error('No se pudo copiar');
  }
};

// ---- In-person reservation (step 1 of the two-step in-person flow) ----

const remintingDeposit = ref(false);

// Derived from what this PR was actually booked at rather than a constant
// here, so a rate change never makes the breakdown contradict the total.
const perStoreFeeLabel = computed(() => {
  const count = Number(request.value?.in_person_store_count) || 0;
  const total = Number(request.value?.deposit_amount_usd) || 0;
  if (!count || !total) return '—';
  return (total / count).toFixed(2).replace(/\.00$/, '');
});

const copyDepositLink = async () => {
  const link = request.value?.deposit_payment_link;
  if (!link) return;
  try {
    await navigator.clipboard.writeText(link);
    $toast.success(t.value.copied);
  } catch (e) {
    $toast.error('No se pudo copiar');
  }
};

const remintDepositLink = async () => {
  remintingDeposit.value = true;
  try {
    await $customFetch(`${apiNs.value}/purchase-requests/${request.value.id}/deposit-link`, {
      method: 'POST',
    });
    await fetchRequest();
    $toast.success(t.value.depositLinkGenerated);
  } catch (e) {
    $toast.error(e?.data?.message || 'No se pudo generar el link');
  } finally {
    remintingDeposit.value = false;
  }
};

const handleMarkPurchased = async () => {
  processing.value = true;
  try {
    const response = await $customFetch(`${apiNs.value}/purchase-requests/${request.value.id}/mark-purchased`, {
      method: 'POST'
    });
    await fetchRequest();
    showPurchaseModal.value = false;
    $toast.success('Marked as purchased successfully');
  } catch (e) {
    console.error(e);
    $toast.error('Error marking as purchased');
  } finally {
    processing.value = false;
  }
};

const handleReject = async () => {
    try {
        await $customFetch(`${apiNs.value}/purchase-requests/${request.value.id}/reject`, {
            method: 'PUT',
            body: { reason: rejectReason.value }
        });
        showRejectModal.value = false;
        await fetchRequest();
        $toast.success('Request rejected');
    } catch (e) {
        $toast.error('Error rejecting request');
    }
};

const confirmDelete = async () => {
    try {
        await $customFetch(`${apiNs.value}/purchase-requests/${request.value.id}`, {
            method: 'DELETE'
        });
        $toast.success('Request deleted');
        showDeleteModal.value = false;
        router.push(listUrl.value);
    } catch (e) {
        console.error(e);
        $toast.error('Failed to delete request');
    }
};

onMounted(() => {
  fetchRequest();
});
</script>
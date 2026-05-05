"use client"

export const runtime = "edge";

import { useState, useEffect, useRef, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Separator } from "@/components/ui/separator"
import { Badge } from "@/components/ui/badge"
import { Package, Plus, Receipt, History, Trash2, AlertTriangle, LogOut } from "lucide-react"
import Auth from "@/components/Auth"
import Inventory from "@/components/Inventory"
import Ticket from "@/components/Ticket"

const CustomDialog = ({ isOpen, onClose, onConfirm, title, description }) => {
  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white p-6 rounded-lg shadow-lg w-full max-w-md">
        <h3 className="text-lg font-semibold mb-2">{title}</h3>
        <p className="mb-4">{description}</p>
        <div className="flex justify-end space-x-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" onClick={onConfirm}>Confirm</Button>
        </div>
      </div>
    </div>
  )
}

export default function InventoryPage() {
  const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001"

  // Authentication state
  const [token, setToken] = useState(null)
  const [isLoading, setIsLoading] = useState(true)

  // Shared state
  const [products, setProducts] = useState([])
  const [tickets, setTickets] = useState([])
  const [activeTicket, setActiveTicket] = useState(null)
  const [showTicket, setShowTicket] = useState(false)
  const [showAddForm, setShowAddForm] = useState(false)
  const [showEditForm, setShowEditForm] = useState(false)
  const [showTicketHistory, setShowTicketHistory] = useState(false)
  const [editProduct, setEditProduct] = useState(null)
  const [notification, setNotification] = useState("")
  const [selectedProducts, setSelectedProducts] = useState([])
  const [showActionsDropdown, setShowActionsDropdown] = useState(false)
  const [imageFiles, setImageFiles] = useState([])
  const [tempImages, setTempImages] = useState([])
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedTicketItems, setSelectedTicketItems] = useState([])
  const [showTicketActionsDropdown, setShowTicketActionsDropdown] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [filter, setFilter] = useState("all")
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleteAction, setDeleteAction] = useState(null)
  const [deleteCount, setDeleteCount] = useState(0)
  const itemsPerPage = 50
  const searchInputRef = useRef(null)
  const inventorySearchRef = useRef(null)
  const scannerInputRef = useRef(null)
  const inventoryScannerInputRef = useRef(null)

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    category: "",
    price: 0,
    cost: 0,
    sku: "",
    barcode: "",
    trackQuantity: false,
    quantity: 0,
    lowStock: 0,
    supplier: "",
    inventoryLocation: "",
  })

  const showNotification = useCallback((message) => {
    setNotification(message)
    setTimeout(() => setNotification(""), 3000)
  }, [])

  const handleLogout = useCallback(() => {
    localStorage.removeItem('token')
    setToken(null)
    setProducts([])
    setTickets([])
    setActiveTicket(null)
    setShowTicket(false)
    setShowAddForm(false)
    setShowEditForm(false)
    setShowTicketHistory(false)
    setSelectedProducts([])
    setSelectedTicketItems([])
    setIsLoading(false)
  }, [])

  const fetchProducts = useCallback(async (token) => {
    if (!token) {
      console.warn("fetchProducts: No token provided, skipping API call")
      setIsLoading(false)
      return
    }
    try {
      const res = await fetch(`${API_URL}/api/products`, {
        headers: { "Authorization": `Bearer ${token}` }
      })
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}))
        const errorMessage = errorData.message || `Failed to fetch products (Status: ${res.status})`
        console.error("fetchProducts error:", errorMessage, { status: res.status, response: errorData })
        if (errorMessage.includes("Invalid token")) {
          handleLogout()
          showNotification("Session expired. Please log in again.")
        }
        setIsLoading(false)
        return
      }
      const data = await res.json()
      setProducts(data.reverse())
      setSelectedProducts([])
      setCurrentPage(1)
    } catch (error) {
      console.error("fetchProducts failed:", error.message, { error })
      showNotification(`Error fetching products: ${error.message}`)
      handleLogout()
    } finally {
      setIsLoading(false)
    }
  }, [setProducts, setSelectedProducts, setCurrentPage, setIsLoading, handleLogout, showNotification, API_URL])

  const fetchTickets = useCallback(async (token) => {
    if (!token) {
      console.warn("fetchTickets: No token provided, skipping API call")
      setIsLoading(false)
      return
    }
    try {
      const res = await fetch(`${API_URL}/api/tickets`, {
        headers: { "Authorization": `Bearer ${token}` }
      })
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}))
        const errorMessage = errorData.message || `Failed to fetch tickets (Status: ${res.status})`
        console.error("fetchTickets error:", errorMessage, { status: res.status, response: errorData })
        if (errorMessage.includes("Invalid token")) {
          handleLogout()
          showNotification("Session expired. Please log in again.")
        }
        setIsLoading(false)
        return
      }
      const data = await res.json()
      setTickets(data)
    } catch (error) {
      console.error("fetchTickets failed:", error.message, { error })
      showNotification(`Error fetching tickets: ${error.message}`)
      handleLogout()
    } finally {
      setIsLoading(false)
    }
  }, [setTickets, setIsLoading, handleLogout, showNotification, API_URL])

  // Check for token on mount
  useEffect(() => {
    const storedToken = localStorage.getItem('token')
    if (!storedToken) {
      setToken(null)
      setIsLoading(false)
      return
    }
    setToken(storedToken)
    setIsLoading(true)
    Promise.all([fetchProducts(storedToken), fetchTickets(storedToken)]).catch((error) => {
      console.error("Initial data fetch failed:", error)
      setToken(null)
      setIsLoading(false)
    })
  }, [fetchProducts, fetchTickets])

  // Barcode scan handler for inventory view
  useEffect(() => {
    if (showTicket || !inventoryScannerInputRef.current) return

    const handleKeyDown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault()
        const barcode = inventoryScannerInputRef.current.value.trim()
        if (barcode) {
          setSearchQuery(barcode)
          setCurrentPage(1)
          inventoryScannerInputRef.current.value = ""
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showTicket])

  const handleLogin = useCallback((token) => {
    localStorage.setItem('token', token)
    setToken(token)
    setIsLoading(true)
    Promise.all([fetchProducts(token), fetchTickets(token)]).catch((error) => {
      console.error("Data fetch after login failed:", error)
      setToken(null)
      setIsLoading(false)
    })
  }, [fetchProducts, fetchTickets])

  const getStockStatus = useCallback((product) => !product.trackQuantity ? { label: "Not Tracked", variant: "secondary" } : product.quantity === 0 ? { label: "Out of Stock", variant: "destructive" } : product.quantity <= product.lowStock ? { label: "Low Stock", variant: "yellow" } : { label: "In Stock", variant: "default" }, [])

  const activeTickets = tickets.filter(t => t.status === 'active')
  const deductedTickets = tickets.filter(t => t.status === 'deducted')

  const createTicket = useCallback(async () => {
    if (!token) {
      showNotification("Please log in to create a ticket")
      handleLogout()
      return
    }
    try {
      const res = await fetch(`${API_URL}/api/tickets`, {
        method: 'POST',
        headers: { "Authorization": `Bearer ${token}` }
      })
      if (!res.ok) {
        const text = await res.text()
        let errorMessage = `Failed to create ticket (Status: ${res.status})`
        try {
          const errorData = JSON.parse(text)
          errorMessage = errorData.message || errorMessage
          if (errorMessage.includes("Invalid token")) {
            handleLogout()
            showNotification("Session expired. Please log in again.")
            return
          }
        } catch {
          errorMessage = `Server returned non-JSON response: ${text.slice(0, 50)}...`
        }
        throw new Error(errorMessage)
      }
      const { ticket } = await res.json()
      setTickets((prev) => [...prev, ticket])
      setActiveTicket(ticket._id)
      setShowTicket(true)
      setShowAddForm(false)
      setShowEditForm(false)
      setShowTicketHistory(false)
      showNotification(`Ticket #${ticket.ticketNumber} created`)
    } catch (error) {
      showNotification(`Error creating ticket: ${error.message}`)
    }
  }, [token, showNotification, handleLogout, setTickets, setActiveTicket, setShowTicket, setShowAddForm, setShowEditForm, setShowTicketHistory, API_URL])

  const confirmDelete = useCallback((action, count) => {
    setDeleteAction(() => action)
    setDeleteCount(count)
    setShowDeleteConfirm(true)
  }, [])

  const handleDeleteConfirm = useCallback(async () => {
    if (deleteAction) try { await deleteAction() } catch (error) { showNotification(`Error deleting: ${error.message}`) }
    setShowDeleteConfirm(false)
    setDeleteAction(null)
    setDeleteCount(0)
  }, [deleteAction, showNotification])

  const handleDeleteCancel = useCallback(() => {
    setShowDeleteConfirm(false)
    setDeleteAction(null)
    setDeleteCount(0)
  }, [])

  const renderSidebar = () => (
    <div className="w-64 bg-gray-50 border-r p-4 space-y-4">
      <div className="flex items-center space-x-2 mb-6">
        <Package className="h-6 w-6 text-blue-600" />
        <h1 className="text-xl font-bold text-gray-900">Inventory</h1>
      </div>
      <div className="space-y-2">
        <Button
          variant={!showTicket && !showAddForm && !showEditForm && !showTicketHistory ? "default" : "ghost"}
          className="w-full justify-start"
          onClick={() => {
            setShowTicket(false)
            setShowAddForm(false)
            setShowEditForm(false)
            setShowTicketHistory(false)
          }}
        >
          <Package className="mr-2 h-4 w-4" /> Inventory List
        </Button>
        {!showEditForm && (
          <Button
            variant={showAddForm ? "default" : "ghost"}
            className="w-full justify-start"
            onClick={() => {
              setShowAddForm(true)
              setShowTicket(false)
              setShowTicketHistory(false)
            }}
          >
            <Plus className="mr-2 h-4 w-4" /> Add Product
          </Button>
        )}
        <Button variant="ghost" className="w-full justify-start" onClick={createTicket}>
          <Receipt className="mr-2 h-4 w-4" /> New Ticket
        </Button>
        <Button variant="ghost" className="w-full justify-start" onClick={handleLogout}>
          <LogOut className="mr-2 h-4 w-4" /> Logout
        </Button>
      </div>
      {activeTickets.length > 0 && (
        <div className="space-y-2">
          <Separator />
          <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wide">Active Tickets</h3>
          <div className="space-y-1">
            {activeTickets.map((ticket) => (
              <Button
                key={ticket._id}
                variant={activeTicket === ticket._id ? "default" : "ghost"}
                className="w-full justify-between text-sm"
                onClick={() => {
                  setActiveTicket(ticket._id)
                  setShowTicket(true)
                  setShowAddForm(false)
                  setShowEditForm(false)
                  setShowTicketHistory(false)
                }}
              >
                <span>Ticket #{ticket.ticketNumber}</span>
                <Badge variant="secondary">{ticket.items.length}</Badge>
              </Button>
            ))}
          </div>
        </div>
      )}
      <div className="space-y-2">
        <Separator />
        <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wide">Checked Out Tickets</h3>
        <div className="space-y-1">
          <Button
            variant={showTicketHistory ? "default" : "ghost"}
            className="w-full justify-start"
            onClick={() => {
              setShowTicketHistory(true)
              setShowTicket(false)
              setShowAddForm(false)
              setShowEditForm(false)
            }}
          >
            <History className="mr-2 h-4 w-4" /> View History
          </Button>
          {deductedTickets.length > 0 && (
            <Button
              variant="ghost"
              className="w-full justify-start text-red-600"
              onClick={() => confirmDelete(() => {
                (async () => {
                  try {
                    const res = await fetch(`${API_URL}/api/tickets/clear`, {
                      method: 'DELETE',
                      headers: { "Authorization": `Bearer ${token}` }
                    })
                    if (!res.ok) {
                      const text = await res.text()
                      let errorMessage = `Failed to clear deducted tickets (Status: ${res.status})`
                      try {
                        const errorData = JSON.parse(text)
                        errorMessage = errorData.message || errorMessage
                      } catch {
                        errorMessage = `Server returned non-JSON response: ${text.slice(0, 50)}...`
                      }
                      throw new Error(errorMessage)
                    }
                    const data = await res.json()
                    showNotification(data.message)
                    setTickets((prev) => prev.filter((t) => t.status !== 'deducted'))
                  } catch (error) {
                    showNotification(`Error clearing deducted tickets: ${error.message}`)
                  }
                })()
              }, deductedTickets.length)}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Clear All Deducted
            </Button>
          )}
        </div>
      </div>
    </div>
  )

  // Early return for Auth component if no token
  if (!token && !isLoading) {
    return <Auth onLogin={handleLogin} API_URL={API_URL} />
  }

  return (
    <div className="flex min-h-screen bg-gray-50">
      {isLoading ? (
        <div className="flex items-center justify-center w-full h-screen">
          <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <>
          {renderSidebar()}
          <div className="flex-1 p-6 relative">
            {notification && (
              <div className="fixed top-4 right-4 z-50 animate-slide-in-right">
                <Alert className="max-w-md shadow-lg transition-opacity duration-300">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>{notification}</AlertDescription>
                </Alert>
              </div>
            )}
            <style jsx>{`
              @keyframes slide-in-right {
                from {
                  transform: translateX(100%);
                  opacity: 0;
                }
                to {
                  transform: translateX(0);
                  opacity: 1;
                }
              }
              .animate-slide-in-right {
                animation: slide-in-right 0.3s ease-out;
              }
            `}</style>
            <CustomDialog
              isOpen={showDeleteConfirm}
              onClose={handleDeleteCancel}
              onConfirm={handleDeleteConfirm}
              title="Confirm Deletion"
              description={`Are you sure you want to delete ${deleteCount} ${deleteCount === 1 ? "item" : "items"}? This action cannot be undone.`}
            />
            {(!showTicket && !showTicketHistory) && (
              <Inventory
                products={products}
                setProducts={setProducts}
                showAddForm={showAddForm}
                setShowAddForm={setShowAddForm}
                showEditForm={showEditForm}
                setShowEditForm={setShowEditForm}
                editProduct={editProduct}
                setEditProduct={setEditProduct}
                formData={formData}
                setFormData={setFormData}
                selectedProducts={selectedProducts}
                setSelectedProducts={setSelectedProducts}
                showActionsDropdown={showActionsDropdown}
                setShowActionsDropdown={setShowActionsDropdown}
                imageFiles={imageFiles}
                setImageFiles={setImageFiles}
                tempImages={tempImages}
                setTempImages={setTempImages}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                filter={filter}
                setFilter={setFilter}
                currentPage={currentPage}
                setCurrentPage={setCurrentPage}
                API_URL={API_URL}
                showNotification={showNotification}
                fetchProducts={fetchProducts}
                getStockStatus={getStockStatus}
                itemsPerPage={itemsPerPage}
                inventorySearchRef={inventorySearchRef}
                inventoryScannerInputRef={inventoryScannerInputRef}
                token={token}
                handleLogout={handleLogout}
              />
            )}
            {(showTicket || showTicketHistory) && (
              <Ticket
                tickets={tickets}
                setTickets={setTickets}
                activeTicket={activeTicket}
                setActiveTicket={setActiveTicket}
                showTicket={showTicket}
                setShowTicket={setShowTicket}
                selectedTicketItems={selectedTicketItems}
                setSelectedTicketItems={setSelectedTicketItems}
                showTicketActionsDropdown={showTicketActionsDropdown}
                setShowTicketActionsDropdown={setShowTicketActionsDropdown}
                products={products}
                API_URL={API_URL}
                showNotification={showNotification}
                scannerInputRef={scannerInputRef}
                searchInputRef={searchInputRef}
                fetchProducts={fetchProducts}
                token={token}
              />
            )}
          </div>
        </>
      )}
    </div>
  )
}